import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAvatarInitials,
  getDeterministicAvatarTone,
  MAX_PROFILE_PHOTO_BYTES,
  validateProfilePhotoFile,
} from './profileStorage.ts';

function fakeFile(name: string, type: string, sizeBytes: number): File {
  return {
    name,
    type,
    size: sizeBytes,
  } as unknown as File;
}

test('validateProfilePhotoFile menerima JPG, JPEG, PNG, dan WEBP di bawah 5 MB', () => {
  for (const [name, mime] of [
    ['avatar.jpg', 'image/jpeg'],
    ['foto.jpeg', 'image/jpeg'],
    ['santri.png', 'image/png'],
    ['profil.webp', 'image/webp'],
  ]) {
    const res = validateProfilePhotoFile(fakeFile(name, mime, 250_000));
    assert.equal(res.ok, true, `Seharusnya menerima ${name}`);
  }
});

test('validateProfilePhotoFile menolak format tidak didukung dan file > 5 MB', () => {
  const gif = validateProfilePhotoFile(fakeFile('anim.gif', 'image/gif', 100_000));
  assert.equal(gif.ok, false);

  const svg = validateProfilePhotoFile(fakeFile('icon.svg', 'image/svg+xml', 5000));
  assert.equal(svg.ok, false);

  const tooBig = validateProfilePhotoFile(
    fakeFile('besar.png', 'image/png', MAX_PROFILE_PHOTO_BYTES + 1024)
  );
  assert.equal(tooBig.ok, false);
});

test('getAvatarInitials dan getDeterministicAvatarTone menghasilkan inisial bersih dan tone per pengguna', () => {
  assert.equal(getAvatarInitials('Ust. Muhammad Riza Zikri'), 'MZ');
  assert.equal(getAvatarInitials('Bpk. Hendra Kusuma'), 'HK');
  assert.equal(getAvatarInitials('Ahmad'), 'AH');

  const toneA = getDeterministicAvatarTone('admin.riza');
  const toneB = getDeterministicAvatarTone('wali.hendra');
  assert.ok(toneA.includes('rounded-full') === false && toneA.includes('bg-'));
  assert.ok(toneB.includes('bg-'));
});
