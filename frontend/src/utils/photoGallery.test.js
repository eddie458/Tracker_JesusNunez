import test from 'node:test';
import assert from 'node:assert/strict';
import { galleryIndex, stepPhotoIndex } from './photoGallery.js';

test('opens the clicked photo, with a safe fallback if that photo is removed', () => {
  const photos = [{id:1},{id:5},{id:10}];
  assert.equal(galleryIndex(photos,5),1);
  assert.equal(galleryIndex(photos,99),0);
  assert.equal(galleryIndex([],1),-1);
});
test('gallery navigation wraps in both directions', () => {
  assert.equal(stepPhotoIndex(0,-1,3),2);
  assert.equal(stepPhotoIndex(2,1,3),0);
  assert.equal(stepPhotoIndex(1,1,3),2);
  assert.equal(stepPhotoIndex(1,-1,3),0);
  assert.equal(stepPhotoIndex(0,1,1),0);
  assert.equal(stepPhotoIndex(0,-1,1),0);
  assert.equal(stepPhotoIndex(0,1,0),-1);
});
