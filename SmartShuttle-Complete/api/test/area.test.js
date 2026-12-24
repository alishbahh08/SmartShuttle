import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeApp } from '../app.js';

test('area reports check driver, assignment, stop and optional point', async () => {
  let role = 'student', assigned = true, update;
  const collections = {
    sessions: { findOne: () => ({userId:1}) },
    users: { findOne: () => ({_id:1,role}) },
    trips: {
      findOne: f => assigned && f.driverId === 1 && f.status === 'scheduled' && {routeId:2},
      updateOne: (filter, changes) => { update = changes; return {matchedCount:1}; }
    },
    routes: {findOne:()=>({stops:[{name:'A'},{name:'B'}]})},
    locations: {findOne: f => f._id==='A' && {location:{type:'Point',coordinates:[73,34]}}}
  };
  const server = makeApp({db:{collection:k=>collections[k]}}).listen(0,'127.0.0.1');
  await once(server,'listening');
  const send = async area => (await fetch('http://127.0.0.1:'+server.address().port+'/api/trips/'+'1'.repeat(24)+'/location',{
    method:'PATCH',headers:{authorization:'Bearer '+'a'.repeat(64),'content-type':'application/json'},body:JSON.stringify({area})
  })).status;
  try {
    assert.equal(await send('A'),403);
    role='driver'; assigned=false;
    assert.equal(await send('A'),404);
    assigned=true;
    assert.equal(await send('C'),400);
    assert.equal(update,undefined);
    assert.equal(await send('A'),204);
    assert.deepEqual(update.$set.location.coordinates,[73,34]);
    assert.equal(await send('B'),204);
    assert.equal(update.$set.currentArea,'B');
    assert.ok(update.$set.locatedAt instanceof Date);
    assert.ok('location' in update.$unset);
  } finally {server.close();}
});
