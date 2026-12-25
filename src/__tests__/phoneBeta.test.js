import { handlePhoneApiRequest } from '../server/phone/phoneApiRouter';

test.each(['/api/v1/phone', '/.netlify/functions/phone', '/api/phone'])(
  'closed beta rejects both pairing steps at %s before any storage access',
  async base => {
    for (const action of ['start', 'complete']) {
      const response = await handlePhoneApiRequest({
        httpMethod: 'POST', path: base + '/pair/' + action + '/', headers: {}, body: '{}'
      });
      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body).code).toBe('PHONE_BETA_LOCKED');
    }
  }
);
