import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BusFront,
  CheckCircle2,
  Layers3,
  Moon,
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sun,
  X,
  CalendarDays,
  Navigation,
  RefreshCw,
  Radio,
  CircleHelp,
  Search,
  Shield,
  Clock,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  MapPin,
  Route,
  Ticket,
  Users,
} from 'lucide-react';
import { demoAuth, demoRequest } from './demo';
import './style.css';

const date = (value) =>
  new Intl.DateTimeFormat('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Karachi',
  }).format(new Date(value));
const navigation = {
  student: [
    ['Departures', BusFront],
    ['My reservations', Ticket],
  ],
  driver: [['Assigned trips', BusFront]],
  admin: [
    ['Departures', BusFront],
    ['Manage routes & trips', Route],
    ['Analytics', LayoutDashboard],
    ['Query lab', FlaskConical],
  ],
};
async function request(path, token, method = 'GET', body) {
  if (token?.startsWith('demo:')) return demoRequest(path, method, body);
  const response = await fetch('/api' + path, {
    method,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return;
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Campus API unavailable. You can explore using a demo role.');
  }
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.message), { status: response.status });
  return data;
}

function Brand() {
  return (
    <div className="brand">
      <span>
        <BusFront size={24} />
      </span>
      <div>
        <b>SmartShuttle Cloud</b>
        <small>COMSATS · ABBOTTABAD</small>
      </div>
    </div>
  );
}
function SignIn({ login, register, enterDemo }) {
  const [mode, setMode] = useState('student');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [created, setCreated] = useState(false);
  const registering = mode === 'register';
  const staff = mode === 'staff';
  const hostedDemo = import.meta.env.VITE_DEMO_PREVIEW === 'true';

  async function submit(fields) {
    if (!registering) return login(fields);
    if (fields.password !== fields.confirmPassword) throw new Error('Passwords do not match.');
    const { user } = await register({
      name: fields.name,
      registrationNumber: fields.registrationNumber,
      password: fields.password,
    });
    setRegistrationNumber(user.registrationNumber);
    setCreated(true);
    setMode('student');
  }
  return (
    <main className="signin">
      <section className="intro">
        <Brand />
        <div>
          <p className="eyebrow">CAMPUS TRANSPORT</p>
          <h1>
            Hello
            <br />
            to your ride
          </h1>
          <p>
            Find your next departure, reserve a seat and check your shuttle’s
            last reported location.
          </p>
        </div>
        <div className="rail">
          <MapPin /> Campus <span /> <BusFront /> On the move <span />{' '}
          <MapPin /> Your stop
        </div>
      </section>
      <section className="login">
        <div>
          <h2>{registering ? 'Create student account' : staff ? 'Staff sign in' : 'Student sign in'}</h2>
          <div className="auth-options" role="group" aria-label="Account options">
            {[['student', 'Student login'], ['register', 'Register'], ['staff', 'Staff login']].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={mode === value} onClick={() => {
                setMode(value);
                setCreated(false);
              }}>{label}</button>
            ))}
          </div>
          {created && <p className="auth-success" role="status">Account created. Sign in with your registration number.</p>}
          {hostedDemo && <p>Account creation and sign-in are available in the database-connected app. Choose a demo role below to explore.</p>}
          <ActionForm key={mode} action={submit} label={registering ? 'Create student account' : 'Sign in'} disabled={hostedDemo}>
            {registering && <label>Full name<input name="name" required maxLength="80" autoComplete="name" /></label>}
            {staff
              ? <label>Email<input name="email" required type="email" maxLength="254" autoComplete="username" /></label>
              : <label>Registration number<input name="registrationNumber" required maxLength="21" placeholder="FA23-BCS-001" autoCapitalize="characters" spellCheck={false} autoComplete="username" value={registrationNumber} onChange={event => setRegistrationNumber(event.target.value)} /></label>}
            <label>Password<input name="password" required type="password" minLength={registering ? 12 : undefined} autoComplete={registering ? 'new-password' : 'current-password'} /></label>
            {registering && <label>Confirm password<input name="confirmPassword" required type="password" minLength="12" autoComplete="new-password" /></label>}
          </ActionForm>
          <div className="demo-entry">
            <p>Explore with sample data</p>
            <div className="demo">
              {['Student', 'Driver', 'Admin'].map(role => (
                <button key={role} onClick={() => enterDemo(role.toLowerCase())}>{role}</button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
function ActionForm({ action, children, label, reset = false, disabled = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (disabled) return;
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      await action(Object.fromEntries(new FormData(form)));
      if (reset) form.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} aria-busy={busy}>
      {children}
      <button className="primary" disabled={busy || disabled}>
        {busy ? 'Working…' : label}
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
  );
}
function Table({ columns, rows }) {
  if (!rows.length) return <p className="empty">No records to display.</p>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, cells }) => (
            <tr key={key}>
              {cells.map((cell, index) => (
                <td key={columns[index]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const campusSlides = [
  { title: 'Main Campus', caption: 'A Block', image: '/campus-a-block.jpg', source: 'https://commons.wikimedia.org/wiki/File:Comsats_Abbottabad.jpg', credit: 'Majidiqbalwiki · CC BY-SA 3.0' },
  { title: 'Dhamtour Campus', caption: 'View from the New Academic Block', image: '/dhamtour-campus.jpg', source: 'https://www.youtube.com/watch?v=UuI6zNBakJc', credit: 'COMSATS Abbottabad · University video' },
  { title: 'COMSATS Abbottabad', caption: 'Sunset at the university', image: '/campus-sunset.jpg', source: 'https://commons.wikimedia.org/wiki/File:Sunset_At_Comsats_University_Abbottabad.jpg', credit: 'Emraan Abbasi Geo-scientist · CC BY-SA 4.0' },
];

function CampusSlideshow() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const slide = campusSlides[index];
  const move = direction => {
    setPlaying(false);
    setIndex(current => (current + direction + campusSlides.length) % campusSlides.length);
  };
  useEffect(() => {
    if (!playing) return;
    const interval = setInterval(() => setIndex(current => (current + 1) % campusSlides.length), 5500);
    return () => clearInterval(interval);
  }, [playing]);

  return (
    <section className="hero campus-hero campus-slideshow" aria-label="Campus photo slideshow">
      {campusSlides.map((item, position) => (
        <img key={item.image} className={position === index ? 'active' : ''} src={item.image} alt="" />
      ))}
      <div className="hero-copy">
        <span className="hero-label"><GraduationCap size={19} /> COMSATS University Islamabad</span>
        <h2>Abbottabad<br />Campus Shuttle</h2>
        <p>Main Campus &amp; Dhamtour Campus</p>
        <a className="campus-cta" href="#shuttle-schedule"><CalendarDays size={17} /> Browse departures</a>
      </div>
      <div className="slide-caption" aria-live={playing ? 'off' : 'polite'}>
        <strong>{slide.title}</strong>
        <a href={slide.source} target="_blank" rel="noreferrer" title={slide.credit}>{slide.caption} · Source</a>
      </div>
      <div className="slide-controls" role="group" aria-label="Photo controls">
        <button type="button" aria-label="Previous photo" onClick={() => move(-1)}><ChevronLeft size={18} /></button>
        {campusSlides.map((item, position) => (
          <button key={item.image} type="button" className="slide-dot" aria-label={'Show ' + item.title + ': ' + item.caption} aria-pressed={index === position} onClick={() => {
            setPlaying(false);
            setIndex(position);
          }}><span /></button>
        ))}
        <button type="button" aria-label="Next photo" onClick={() => move(1)}><ChevronRight size={18} /></button>
        <button type="button" aria-label={playing ? 'Pause slideshow' : 'Play slideshow'} onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
      </div>
    </section>
  );
}

function CampusMap({ route, selected = 0 }) {
  const stops = route?.stops ?? [];
  const position = stops.length > 1 ? selected / (stops.length - 1) : 0;
  const x = 22 + Math.min(position * 2, 1) * 45;
  const y = 30 + Math.max(position * 2 - 1, 0) * 38;
  const activeStop = stops[selected]?.name;
  const description = route ? 'Route schematic for ' + route.name + ', selected stop: ' + activeStop : 'Campus shuttle route schematic';
  return (
    <div className="map" role="img" aria-label={description}>
      <div className="map-road road-one" /><div className="map-road road-two" /><div className="map-road road-three" />
      <div className="map-track" />
      <span className="map-node campus-node"><MapPin size={18} /></span>
      <span className="map-node stop-node" />
      {activeStop && <span className="map-node bus-node selected-stop" style={{ left: x + '%', top: y + '%' }}><MapPin size={20} /></span>}
      {activeStop && <span className="map-label active-stop-label" style={{ left: x + '%', top: y + '%' }}>{activeStop}</span>}
      <span className="map-caption"><Layers3 size={14} /> Route schematic</span>
    </div>
  );
}

function RouteTimeline({ route, selected, onSelect }) {
  return (
    <ol className="route-timeline" aria-label="Stops in order">
      {route.stops.map((stop, index) => (
        <li key={index}>
          <button type="button" aria-pressed={index === selected} onClick={() => onSelect(index)}>
            <MapPin size={15} /> {stop.name}
          </button>
        </li>
      ))}
    </ol>
  );
}

function NextRide({ trips, reservations, change, openBookings }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const trip = trips.reduce((next, candidate) => {
    const departure = Date.parse(candidate.departure);
    return departure > now && (!next || departure < Date.parse(next.departure)) ? candidate : next;
  }, null);
  if (!trip) return null;
  const booking = reservations.find(r => r.tripId === trip._id && r.status !== 'cancelled');
  const seats = trip.capacity - trip.booked;
  const minutes = Math.ceil((Date.parse(trip.departure) - now) / 60_000);
  const seconds = Math.ceil((Date.parse(trip.departure) - now) / 1000);
  const duration = seconds < 60 ? seconds + 's' : minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm';
  return (
    <section className="card next-ride" aria-labelledby="next-ride-title">
      <div className="next-icon"><BusFront size={26} /></div>
      <div className="next-route">
        <h2 id="next-ride-title">Next matching departure</h2>
        <strong>{trip.route.name}</strong>
        <p>{trip.shuttle} · {date(trip.departure)} PKT</p>
      </div>
      <div className="countdown"><Clock size={17} /><div><strong>{duration}</strong><small>Until departure</small></div></div>
      <div className="next-action">
        <span>{seats > 0 ? seats + ' seats available' : 'Waitlist available'}</span>
        {booking
          ? <button type="button" className="primary" onClick={openBookings}><Ticket size={16} /> View booking</button>
          : <ActionForm key={trip._id} action={() => change(trip._id, 'POST')} label={seats > 0 ? 'Reserve next ride' : 'Join next ride waitlist'} />}
      </div>
    </section>
  );
}

function BoardingPass({ reservation, student }) {
  const confirmed = reservation.status === 'confirmed';
  return (
    <article className="boarding-pass">
      <div className="pass-top">
        <span><Ticket size={18} /> {confirmed ? 'Boarding pass' : 'Waitlist receipt'}</span>
        <strong>{confirmed ? 'Confirmed' : 'Waitlisted'}</strong>
      </div>
      <h3>{reservation.route}</h3>
      <dl>
        <div><dt>Passenger</dt><dd>{student}</dd></div>
        {reservation.shuttle && <div><dt>Shuttle</dt><dd>{reservation.shuttle}</dd></div>}
        <div><dt>Departure</dt><dd>{date(reservation.departure)} PKT</dd></div>
      </dl>
      <div className="pass-reference"><span>Booking reference</span><code>{reservation._id}</code></div>
    </article>
  );
}

function TripDetails({ trip, onClose }) {
  const dialog = useRef(null);
  const [selected, setSelected] = useState(0);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog ref={dialog} className="trip-dialog" onClose={onClose} aria-labelledby="trip-details-title">
      <div className="dialog-heading">
        <span className="badge"><BusFront size={16} /> {trip.route.code} · {trip.shuttle}</span>
        <button type="button" aria-label="Close trip details" onClick={() => dialog.current.close()}><X size={20} /></button>
      </div>
      <h2 id="trip-details-title">{trip.route.name}</h2>
      <p className="line"><Clock size={16} /> {date(trip.departure)} PKT</p>
      <CampusMap route={trip.route} selected={selected} />
      <h3>Stops in order</h3>
      <RouteTimeline route={trip.route} selected={selected} onSelect={setSelected} />
      <p className="capacity">{trip.capacity - trip.booked} of {trip.capacity} seats available</p>
    </dialog>
  );
}

function TripCard({ trip, user, booking, change, run }) {
  const [edit, setEdit] = useState(false);
  const [details, setDetails] = useState(false);
  const [lng, lat] = trip.location?.coordinates ?? [];
  const seats = trip.capacity - trip.booked;
  return (
    <article className="card trip-card">
      <div className="card-top">
        <span className="badge">
          <BusFront size={16} /> {trip.route.code} · {trip.shuttle}
        </span>
        <span className={seats ? 'available' : 'waiting'}>
          {seats ? seats + ' seats open' : 'Waitlist available'}
        </span>
      </div>
      <h2>{trip.route.name}</h2>
      <p className="line">
        <Clock size={16} /> {date(trip.departure)} PKT
      </p>
      <ul className="stops">
        {trip.route.stops.map((stop, i) => (
          <li key={i}>{stop.name}</li>
        ))}
      </ul>
      <div className="seat-meter" aria-label={trip.booked + ' of ' + trip.capacity + ' seats booked'}>
        <span style={{ width: (trip.booked / trip.capacity * 100) + '%' }} />
      </div>
      <p className="capacity">{trip.booked} of {trip.capacity} seats booked</p>
      <div className="area-report">
        <strong><MapPin size={15} /> Last reported area</strong>
        <span>{trip.currentArea || (lat != null && lng != null ? lat.toFixed(4) + ', ' + lng.toFixed(4) : 'Awaiting driver update')}</span>
        {trip.locatedAt && <small>{date(trip.locatedAt)} PKT</small>}
      </div>
      {trip.distanceMeters !== undefined && (
        <p>{(trip.distanceMeters / 1000).toFixed(2)} km from reported point</p>
      )}
      <button type="button" className="trip-details-button" onClick={() => setDetails(true)}><Route size={16} /> Trip details</button>
      {details && <TripDetails trip={trip} onClose={() => setDetails(false)} />}
      {booking && <p className="booking-state"><Ticket size={16} /> {booking.status === 'confirmed' ? 'Seat reserved' : 'On the waitlist'}</p>}
      {user.role === 'student' && (
        <ActionForm
          action={() => change(trip._id, booking ? 'DELETE' : 'POST')}
          label={
            booking
              ? 'Cancel ' + booking.status + ' reservation'
              : seats
                ? 'Reserve seat'
                : 'Join waitlist'
          }
        />
      )}
      {user.role === 'driver' && (
        <>
          <button onClick={() => setEdit(!edit)}>
            {edit ? 'Close location editor' : 'Update location'}
          </button>
          {edit && (
            <ActionForm
              action={(fields) =>
                run('/trips/' + trip._id + '/location', 'PATCH', fields)
              }
              label="Save location"
            >
              <label>Current area
                <select name="area" defaultValue={trip.currentArea || ''} required>
                  <option value="" disabled>Choose a stop</option>
                  {trip.route.stops.map((stop, i) =>
                    <option key={i} value={stop.name}>{stop.name}</option>)}
                </select>
              </label>
              <small>Update only when safely stopped.</small>
            </ActionForm>
          )}
        </>
      )}
    </article>
  );
}
function Management({ routes, drivers, dispatch, run, get }) {
  const [matches, setMatches] = useState(null);
  return (
    <>
      <div className="grid">
        <article className="card">
          <h2>Add a route</h2>
          <ActionForm
            reset
            label="Save route"
            action={(f) =>
              run('/routes', 'POST', {
                ...f,
                stops: f.stops
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          >
            <label>
              Route code
              <input name="code" required maxLength="12" />
            </label>
            <label>
              Route name
              <input name="name" required maxLength="80" />
            </label>
            <label>
              Description
              <input name="description" required maxLength="250" />
            </label>
            <label>
              Stops in order, separated by commas
              <input name="stops" required />
            </label>
          </ActionForm>
        </article>
        <article className="card">
          <h2>Schedule a departure</h2>
          <ActionForm
            reset
            label="Publish trip"
            action={(f) =>
              run('/trips', 'POST', {
                ...f,
                capacity: Number(f.capacity),
                departure: new Date(f.departure + ':00+05:00').toISOString(),
              })
            }
          >
            <label>
              Route
              <select name="routeId" required>
                {routes.map((route) => (
                  <option key={route._id} value={route._id}>
                    {route.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Driver
              <select name="driverId" required>
                {drivers.map((driver) => (
                  <option key={driver._id} value={driver._id}>
                    {driver.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Shuttle identifier
              <input name="shuttle" required maxLength="30" />
            </label>
            <label>
              Departure in Pakistan time
              <input name="departure" required type="datetime-local" />
            </label>
            <label>
              Seats
              <input name="capacity" required type="number" min="1" max="100" />
            </label>
          </ActionForm>
        </article>
      </div>
      <article className="card panel">
        <h2>Dispatch</h2>
        <Table
          columns={['Shuttle', 'Departure (PKT)', 'Reserved', 'Trip status']}
          rows={dispatch.map((trip) => ({
            key: trip._id,
            cells: [
              trip.shuttle + ' · ' + trip.route.name,
              date(trip.departure),
              trip.booked,
              <ActionForm
                action={({ status }) =>
                  run('/trips/' + trip._id + '/status', 'PATCH', { status })
                }
                label="Apply"
              >
                <label>
                  Close trip
                  <select name="status">
                    <option value="cancelled">Cancel trip</option>
                    {new Date(trip.departure) <= new Date() && (
                      <option value="completed">Mark complete</option>
                    )}
                  </select>
                </label>
              </ActionForm>,
            ],
          }))}
        />
      </article>
      <article className="card panel">
        <h2>Route catalogue</h2>
        <ActionForm
          action={async ({ q }) =>
            setMatches(
              q.trim() ? await get('/routes?q=' + encodeURIComponent(q)) : null,
            )
          }
          label="Search"
        >
          <label>
            Search route names and descriptions
            <input name="q" type="search" />
          </label>
        </ActionForm>
        <Table
          columns={['Code', 'Route', 'Stops']}
          rows={(matches ?? routes).map((r) => ({
            key: r._id,
            cells: [r.code, r.name, r.stops.map((s) => s.name).join(' → ')],
          }))}
        />
      </article>
    </>
  );
}
function Dashboard({ token, user, logout }) {
  const menu = navigation[user.role];
  const [page, setPage] = useState(menu[0][0]);
  const [data, setData] = useState({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [near, setNear] = useState('');
  const [routeFilter, setRouteFilter] = useState('');
  const [search, setSearch] = useState('');
  const [mapRoute, setMapRoute] = useState('');
  const [mapStop, setMapStop] = useState(null);
  const [dark, setDark] = useState(() => localStorage.getItem('smartshuttle-theme') === 'dark');
  const [seatFilter, setSeatFilter] = useState('all');
  const isDemo = token.startsWith('demo:');
  const [version, setVersion] = useState(0);
  const get = (path) => request(path, token);
  useEffect(() => {
    let active = true;
    setData({});
    setError('');
    async function load() {
      try {
        let result;
        if (page === 'Analytics') result = { report: await get('/analytics') };
        else if (page === 'Query lab')
          result = { lab: await get('/query-lab') };
        else if (page === 'Manage routes & trips') {
          const [routes, drivers, dispatch] = await Promise.all([
            get('/routes'),
            get('/drivers'),
            get('/dispatch'),
          ]);
          result = { routes, drivers, dispatch };
        } else if (page === 'My reservations')
          result = { reservations: await get('/reservations') };
        else {
          const query = new URLSearchParams(near);
          if (routeFilter) query.set('route', routeFilter);
          const [trips, routes, reservations] = await Promise.all([
            get('/trips?' + query),
            get('/routes'),
            user.role === 'student' ? get('/reservations') : [],
          ]);
          result = { trips, routes, reservations };
        }
        if (active) setData(result);
      } catch (err) {
        if (active) setError(err.message);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [page, token, version, near, routeFilter, user.role]);
  async function run(path, method, body) {
    const result = await request(path, token, method, body);
    setNotice(
      path.startsWith('/reservations/') && result?.status
        ? 'Reservation ' + result.status + '.'
        : 'Saved successfully.',
    );
    setVersion((v) => v + 1);
  }
  const change = (trip, method) => run('/reservations/' + trip, method);
  const visibleTrips = (data.trips ?? []).filter(trip => {
    const keywords = [trip.route.name, trip.route.code, trip.shuttle, ...trip.route.stops.map(stop => stop.name)].join(' ');
    return keywords.toLowerCase().includes(search.trim().toLowerCase()) &&
      (seatFilter === 'all' || (seatFilter === 'open' ? trip.booked < trip.capacity : trip.booked >= trip.capacity));
  });
  const mapRoutes = [...new Map(visibleTrips.map(trip => [trip.route._id, trip.route])).values()];
  const activeMapRoute = mapRoutes.find(route => route._id === mapRoute) ?? mapRoutes[0];
  const selectedStop = mapStop?.routeId === activeMapRoute?._id ? mapStop?.index ?? 0 : 0;
  const activePasses = page === 'My reservations' ? (data.reservations ?? []).filter(r => ['confirmed', 'waitlisted'].includes(r.status) && Date.parse(r.departure) > Date.now()) : [];
  const initials = user.name.split(' ').slice(0, 2).map(word => word[0]).join('');
  return (
    <div className="shell" data-theme={dark ? 'dark' : 'light'}>
      <aside>
        <Brand />
        <nav aria-label="Dashboard navigation">
          <small className="nav-heading">WORKSPACE</small>
          {menu.map(([item, Icon]) => (
            <button
              key={item}
              className={item === page ? 'selected' : ''}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => {
                setPage(item);
                setNotice('');
                setSearch('');
              }}
            >
              <Icon size={19} />
              {item}
            </button>
          ))}
        </nav>
        <div className="profile">
          <div className="profile-info"><div className="avatar">{initials}</div><div><strong>{user.name}</strong><small>{user.role}</small></div></div>
          <button type="button" aria-pressed={dark} onClick={() => {
            localStorage.setItem('smartshuttle-theme', dark ? 'light' : 'dark');
            setDark(!dark);
          }}>{dark ? <Sun size={17} /> : <Moon size={17} />} {dark ? 'Light mode' : 'Dark mode'}</button>
          <button onClick={logout}>
            <LogOut size={17} /> {isDemo ? 'Switch role / sign in' : 'Sign out'}
          </button>
        </div>
      </aside>
      <main className="content">
        <header>
          <div>
            <p className="eyebrow">SMARTSHUTTLE / CAMPUS TRANSPORT</p>
            <h1>{page}</h1>
          </div>
          <div className="header-actions">
            {isDemo && <span className="demo-tag"><CircleHelp size={15} /> Demo mode</span>}
            <button aria-label="Refresh data" onClick={() => setVersion(v => v + 1)}><RefreshCw size={16} /> <span>Refresh</span></button>
          </div>
        </header>
        {notice && (
          <p className="notice" role="status">
            <CheckCircle2 size={20} /> {notice}
            <button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={17} /></button>
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!error && !Object.keys(data).length && <p role="status">Loading…</p>}
        {(page === 'Departures' || page === 'Assigned trips') && data.trips && (
          <>
            <div className="campus-overview">
              <CampusSlideshow />
              {user.role === 'student' && (
                <NextRide trips={visibleTrips} reservations={data.reservations} change={change} openBookings={() => {
                  setNotice('');
                  setPage('My reservations');
                }} />
              )}
            </div>
            <section className="card campus-route" aria-labelledby="campus-route-title">
              <div className="campus-route-copy">
                <span className="route-kicker"><Navigation size={16} /> Route explorer</span>
                <h2 id="campus-route-title">{activeMapRoute?.name ?? 'Campus routes'}</h2>
                {activeMapRoute?.stops.length > 0
                  ? <RouteTimeline route={activeMapRoute} selected={selectedStop} onSelect={index => setMapStop({ routeId: activeMapRoute._id, index })} />
                  : <p className="line">No routes match your filters.</p>}
              </div>
              <div className="hero-map">
                <CampusMap key={activeMapRoute?._id ?? 'empty'} route={activeMapRoute} selected={selectedStop} />
                {mapRoutes.length > 0 && (
                  <div className="map-controls" role="group" aria-label="Preview a route">
                    {mapRoutes.map(route => (
                      <button key={route._id} type="button" aria-label={'Preview ' + route.name} aria-pressed={activeMapRoute?._id === route._id} onClick={() => setMapRoute(route._id)}>
                        {route.code}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
            <section className="summary" aria-label="Departure summary">
              <div><i><CalendarDays /></i><span><strong>{visibleTrips.length}</strong> Departures</span></div>
              <div><i><Users /></i><span><strong>{visibleTrips.reduce((sum, trip) => sum + trip.capacity - trip.booked, 0)}</strong> Seats available</span></div>
              <div><i><Route /></i><span><strong>{data.routes.length}</strong> Campus routes</span></div>
            </section>
            <section id="shuttle-schedule" className="schedule">
              <div className="section-title"><h2>Shuttle schedule</h2><span><Clock size={15} /> Pakistan time</span></div>
              <div className="filters">
                <label className="search">Search stops or routes
                  <span><Search size={17} /><input type="search" placeholder="e.g. Mandian" value={search} onChange={event => setSearch(event.target.value)} /></span>
                </label>
                <label>
                  Route
                  <select
                    value={routeFilter}
                    onChange={(e) => setRouteFilter(e.target.value)}
                  >
                    <option value="">All routes</option>
                    {data.routes.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
                {user.role !== 'driver' && (
                  <details className="nearby">
                    <summary><Radio size={16} /> Find nearby</summary>
                    <ActionForm
                      action={async ({ lat, lng }) =>
                        setNear(new URLSearchParams({ lat, lng }).toString())
                      }
                      label="Find nearby"
                    >
                      <label>
                        Latitude
                        <input name="lat" type="number" step="any" min="-90" max="90" required />
                      </label>
                      <label>
                        Longitude
                        <input name="lng" type="number" step="any" min="-180" max="180" required />
                      </label>
                    </ActionForm>
                  </details>
                )}
                {near && (
                  <button onClick={() => setNear('')}>
                    Clear location filter
                  </button>
                )}
              </div>
              <div className="seat-filters" role="group" aria-label="Filter by seat availability">
                {[['all', 'All trips'], ['open', 'Seats available'], ['full', 'Waitlist']].map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={seatFilter === value} onClick={() => setSeatFilter(value)}>{label}</button>
                ))}
              </div>
              {visibleTrips.length ? (
                <div className="grid trip-grid">
                  {visibleTrips.map((trip) => (
                    <TripCard
                      key={trip._id}
                      trip={trip}
                      user={user}
                      booking={data.reservations.find(
                        (r) => r.tripId === trip._id && r.status !== 'cancelled',
                      )}
                      change={change}
                      run={run}
                    />
                  ))}
                </div>
              ) : (
                <p className="empty">No departures match your filters.</p>
              )}
            </section>
          </>
        )}
        {activePasses.length > 0 && (
          <section className="passes" aria-labelledby="passes-title">
            <h2 id="passes-title">Upcoming bookings</h2>
            <div className="grid">
              {activePasses.map(reservation => <BoardingPass key={reservation._id} reservation={reservation} student={user.name} />)}
            </div>
          </section>
        )}
        {data.reservations && page === 'My reservations' && (
          <article className="card">
            <h2>Booking history</h2>
            {data.reservations.length === 0 && <p className="line">Reserve a seat or join a waitlist from Departures.</p>}
            <Table
              columns={['Route', 'Departure (PKT)', 'Status', 'Action']}
              rows={data.reservations.map((r) => ({
                key: r._id,
                cells: [
                  r.route,
                  date(r.departure),
                  r.status,
                  r.status !== 'cancelled' &&
                  new Date(r.departure) > new Date() && (
                    <ActionForm
                      action={() => change(r.tripId, 'DELETE')}
                      label="Cancel"
                    />
                  ),
                ],
              }))}
            />
          </article>
        )}
        {data.drivers && (
          <Management
            routes={data.routes}
            drivers={data.drivers}
            dispatch={data.dispatch}
            run={run}
            get={get}
          />
        )}
        {data.report && (
          <div className="grid">
            <article className="card">
              <h2>Route demand</h2>
              <Table
                columns={['Route', 'Trips', 'Reserved', 'Occupancy']}
                rows={data.report.demand.map((d) => ({
                  key: d._id,
                  cells: [d._id, d.trips, d.seats, <div className="occupancy"><meter min="0" max="100" value={Number(d.occupancy)} aria-label={d._id + ' occupancy'} /> <span>{d.occupancy}%</span></div>],
                }))}
              />
            </article>
            <article className="card">
              <h2>Daily reservations by departure</h2>
              <Table
                columns={['Date', 'Seats', 'Running total']}
                rows={data.report.daily.map((d) => ({
                  key: d._id,
                  cells: [d._id, d.seats, d.running],
                }))}
              />
            </article>
          </div>
        )}
        {data.lab && (
          <article className="card">
            <h2>Upcoming departures query</h2>
            {isDemo && <p className="sample-note"><Shield size={16} /> Sample execution statistics</p>}
            <p>
              Compares the compound status/departure index with a forced
              collection scan.
            </p>
            <figure className="query-chart">
              <figcaption>Documents examined by query plan</figcaption>
              {['indexed', 'scan'].map(key => (
                <div className="query-bar" key={key}>
                  <span>{key === 'indexed' ? 'Indexed query' : 'Collection scan'}</span>
                  <meter aria-label={key === 'indexed' ? 'Indexed query documents examined' : 'Collection scan documents examined'} min="0" max={Math.max(1, data.lab.indexed.totalDocsExamined, data.lab.scan.totalDocsExamined)} value={data.lab[key].totalDocsExamined} />
                  <strong>{data.lab[key].totalDocsExamined.toLocaleString()}</strong>
                </div>
              ))}
            </figure>
            <Table
              columns={[
                'Plan',
                'Returned',
                'Documents read',
                'Keys read',
                'Time (ms)',
              ]}
              rows={['indexed', 'scan'].map((key) => {
                const v = data.lab[key];
                return {
                  key,
                  cells: [
                    key,
                    v.nReturned,
                    v.totalDocsExamined,
                    v.totalKeysExamined,
                    v.executionTimeMillis,
                  ],
                };
              })}
            />
            <h2>Trip indexes</h2>
            <ul>
              {data.lab.indexes.map((i) => (
                <li key={i.name}>
                  <code>
                    {i.name} {JSON.stringify(i.key)}
                  </code>
                </li>
              ))}
            </ul>
          </article>
        )}
      </main>
    </div>
  );
}
function App() {
  const [auth, setAuth] = useState(() => import.meta.env.VITE_DEMO_PREVIEW === 'true' ? demoAuth('student') : null);
  return auth ? (
    <Dashboard
      {...auth}
      logout={async () => {
        try {
          await request('/logout', auth.token, 'POST');
        } finally {
          setAuth(null);
        }
      }}
    />
  ) : (
    <SignIn
      register={fields => request('/register', null, 'POST', fields)}
      enterDemo={role => setAuth(demoAuth(role))}
      login={async (fields) =>
        setAuth(await request('/login', null, 'POST', fields))
      }
    />
  );
}
createRoot(document.getElementById('root')).render(<App />);
