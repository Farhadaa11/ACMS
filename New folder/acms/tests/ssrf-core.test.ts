import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicIp, parsePublicHttpsUrl, assertPublicAddresses, createPinnedLookup } from '../lib/ssrf-core.ts';

test('SSRF IP policy rejects private, loopback, link-local, shared and reserved IPv4 ranges', () => {
  for (const ip of ['0.0.0.0','10.1.2.3','100.64.1.2','127.0.0.1','169.254.169.254','172.16.0.1','172.31.255.255','192.0.0.1','192.0.2.1','192.168.1.1','198.18.0.1','198.51.100.1','203.0.113.1','224.0.0.1','255.255.255.255']) assert.equal(isPublicIp(ip), false, ip);
  assert.equal(isPublicIp('8.8.8.8'), true);
  assert.equal(isPublicIp('1.1.1.1'), true);
});

test('SSRF IP policy allows only global-unicast IPv6 and blocks mapped/private/documentation addresses', () => {
  for (const ip of ['::','::1','fe80::1','fc00::1','fd00::1','ff02::1','::ffff:127.0.0.1','2001:db8::1','2002:c000:0201::1']) assert.equal(isPublicIp(ip), false, ip);
  assert.equal(isPublicIp('2606:4700:4700::1111'), true);
});

test('remote URL parser rejects non-HTTPS, credentials, fragments and nonstandard ports', () => {
  for (const url of ['http://example.com/a','https://user:pass@example.com/a','https://example.com:8443/a','https://example.com/a#fragment']) assert.throws(() => parsePublicHttpsUrl(url));
  assert.equal(parsePublicHttpsUrl('https://example.com/a').hostname, 'example.com');
});

test('DNS validation rejects mixed public/private answers and pins the validated address for socket lookup', () => {
  assert.throws(() => assertPublicAddresses([{address:'8.8.8.8',family:4},{address:'127.0.0.1',family:4}]));
  assert.doesNotThrow(() => assertPublicAddresses([{address:'8.8.8.8',family:4},{address:'1.1.1.1',family:4}]));
  const lookup=createPinnedLookup({address:'8.8.8.8',family:4});
  let single:any;lookup('attacker.example',{},(...args:any[])=>single=args);assert.deepEqual(single,[null,'8.8.8.8',4]);
  let all:any;lookup('attacker.example',{all:true},(...args:any[])=>all=args);assert.deepEqual(all,[null,[{address:'8.8.8.8',family:4}]]);
});
