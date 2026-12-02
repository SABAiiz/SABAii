import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePushEndpoint } from '../supabase/functions/push-reminders/endpoint.js';

test('Web Push accepts supported browsers and preserves opaque subscription paths', () => {
  for (const endpoint of [
    'https://fcm.googleapis.com/fcm/send/test',
    'https://android.googleapis.com/gcm/send/test',
    'https://updates.push.services.mozilla.com/wpush/v2/test',
    'https://web.push.apple.com/test',
    'https://wns2-am3p.notify.windows.com/w/?token=test',
  ]) assert.equal(normalizePushEndpoint(endpoint), endpoint);
});

test('Web Push requires HTTPS with a recognized service origin', () => {
  for (const endpoint of [null, '', 'https://example.test/push', 'http://fcm.googleapis.com/test',
    'https://fcm.googleapis.com:8080/test', 'https://fcm.googleapis.com/test#fragment',
  ]) assert.equal(normalizePushEndpoint(endpoint), null, String(endpoint));
});
