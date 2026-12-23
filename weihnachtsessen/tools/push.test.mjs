// Test der Push-Verschlüsselung: ein simulierter Browser entschlüsselt die Nachricht.
import { webcrypto as crypto } from 'node:crypto';
import { encryptPayload, generateVapid, b64u, berlinNow } from '../worker/src/push.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const uaPub = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
const auth = crypto.getRandomValues(new Uint8Array(16));
const sub = { p256dh: b64u.enc(uaPub), auth: b64u.enc(auth) };
const msg = JSON.stringify({ title: 'Heute: Käsespätzle', body: 'Ab 16:30 Uhr anfangen ✓' });
const data = await encryptPayload(sub, msg);
// Entschlüsseln wie ein Browser
const salt = data.slice(0, 16), idlen = data[20], asPub = data.slice(21, 21 + idlen), ct = data.slice(21 + idlen);
const hk = async (s, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
const te = new TextEncoder();
const ikm = await hk(auth, secret, cat(te.encode('WebPush: info\0'), uaPub, asPub), 32);
const cek = await hk(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hk(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), ct));
ok(plain[plain.length - 1] === 2 && new TextDecoder().decode(plain.slice(0, -1)) === msg, 'Nachricht wird korrekt ver- und entschlüsselt');
const v = await generateVapid(); ok(b64u.dec(v.publicKey).length === 65 && v.privateJwk.d, 'VAPID-Schlüssel (65 Byte Public Key)');
ok(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(berlinNow()), 'berlinNow Format ' + berlinNow());
console.log(fails ? 'FEHLER' : 'ALLES OK'); process.exit(fails ? 1 : 0);
