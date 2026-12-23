// The dashboard's first requests, sent as the app starts (13.2b). The page comes in a chunk of
// its own, after the app's, and would ask only then, and one answer after the other: the
// vehicles, then the vehicle's routes and their figures, then the route's fields; and the
// charts' metrics. The address says what it will ask for (client.js sendEarly).
import { sendEarly } from './client.js';

export function sendDashboardRequests({ pathname, search } = window.location) {
  if (pathname !== '/') return;
  const query = new URLSearchParams(search);
  const vehicle = query.get('vehicle');
  const route = query.get('route');
  sendEarly('/device');
  sendEarly('/configuration');
  if (!vehicle) return;
  sendEarly('/session', { 'device-id': vehicle });
  sendEarly('/session/stats', { 'device-id': vehicle });
  if (route) sendEarly('/data/fields', { 'device-id': vehicle, 'session-id': route });
}
