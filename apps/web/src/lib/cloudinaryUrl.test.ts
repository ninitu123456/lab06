import { describe, expect, it } from 'vitest';
import { cloudinaryImage, cloudinarySrcSet } from './cloudinaryUrl';

const URL_CLD = 'https://res.cloudinary.com/demo/image/upload/v1765600000/evidence-feed/a.jpg';

describe('cloudinaryImage', () => {
  it('inserts f_auto,q_auto and a width limit right after /image/upload/', () => {
    expect(cloudinaryImage(URL_CLD, 640)).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1765600000/evidence-feed/a.jpg',
    );
  });

  it('leaves blob: previews of optimistic cards untouched', () => {
    const blob = 'blob:http://localhost:5173/1234-abcd';
    expect(cloudinaryImage(blob, 640)).toBe(blob);
  });

  it('leaves non-Cloudinary URLs untouched', () => {
    const other = 'https://picsum.photos/600/400';
    expect(cloudinaryImage(other, 640)).toBe(other);
  });
});

describe('cloudinarySrcSet', () => {
  it('builds one candidate per width', () => {
    const srcSet = cloudinarySrcSet(URL_CLD, [320, 640]);
    expect(srcSet).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_320/v1765600000/evidence-feed/a.jpg 320w, ' +
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1765600000/evidence-feed/a.jpg 640w',
    );
  });

  it('returns undefined for non-Cloudinary URLs (no srcset attribute)', () => {
    expect(cloudinarySrcSet('blob:http://localhost/x', [320, 640])).toBeUndefined();
  });
});