# SmartShuttle area update

This complete release includes the area update. Run Local-api.cmd and Local-web.cmd with your existing MongoDB server on port 27217.

Use Staff login for the driver. Open Mansehra Link, Update location, choose Qalandarabad and Save location. A student in another window can click Refresh in the dashboard to see the latest report on an upcoming trip. If no departures remain, schedule a new trip as admin. Only update while stopped.

In Compass on smartshuttle check

    db.trips.find({currentArea:{$exists:true}},{shuttle:1,currentArea:1,locatedAt:1,location:1}).sort({locatedAt:-1})

## Optional geographic lookup

The area name and timestamp work immediately. To enable distance search, add one verified point per named stop in the locations collection. Use exactly the same spelling as routes.stops.name. In Compass shell define this helper once.

    function saveStop(name,longitude,latitude) {
      if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude)>180 || Math.abs(latitude)>90) throw Error('Invalid point')
      if (!db.routes.findOne({'stops.name':name})) throw Error('Unknown stop')
      return db.locations.updateOne({_id:name},{$set:{location:{type:'Point',coordinates:[longitude,latitude]}}},{upsert:true})
    }

Call saveStop with the quoted stop name, verified longitude and latitude, in that order. Save the driver's area again to attach the point. A name must refer to the same place across routes. No unverified coordinates are bundled. The nearby search uses the last 15 minutes and a 15 km radius. Unmapped stops clear any outdated coordinates. Reports replace the previous report on that trip. There is no continuous GPS or location history.
