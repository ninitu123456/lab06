import { describe, expect, it } from 'vitest';
import { Post } from '../src/models/Post.js';
import { Story } from '../src/models/Story.js';

// Đọc index khai báo trong schema (không cần MongoDB): khoá hợp đồng Slide 19 và Slide 33.
describe('Mongoose schema contract', () => {
  it('Post has timestamps and the { createdAt: 1 } index', () => {
    expect(Post.schema.get('timestamps')).toBe(true);
    expect(Post.schema.indexes().map(([fields]) => fields)).toContainEqual({ createdAt: 1 });
  });

  it('Post has a compound index with createdAt descending', () => {
    expect(Post.schema.indexes().map(([fields]) => fields)).toContainEqual({ authorUid: 1, createdAt: -1 });
  });

  it('Post enforces one document per author and clientRequestId', () => {
    const index = Post.schema.indexes().find(([fields]) => 'clientRequestId' in fields);
    expect(index?.[0]).toEqual({ authorUid: 1, clientRequestId: 1 });
    expect(index?.[1]).toMatchObject({ unique: true });
  });

  it('Story is removed by a TTL index exactly at expiresAt', () => {
    const index = Story.schema.indexes().find(([fields]) => 'expiresAt' in fields);
    expect(index?.[1]).toMatchObject({ expireAfterSeconds: 0 });
  });
});
