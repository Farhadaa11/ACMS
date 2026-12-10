import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';

export type StorageProvider = 'local' | 's3';

export interface StorageObject {
  key: string;
  body: Buffer;
  contentType?: string;
  metadata?: Record<string, string>;
}

export interface StorageHead {
  key: string;
  exists: boolean;
  size?: number;
  contentType?: string;
  metadata?: Record<string, string>;
}

export interface StorageProviderImpl {
  putObject(key: string, body: Buffer, opts?: { contentType?: string; metadata?: Record<string, string> }): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  headObject(key: string): Promise<StorageHead>;
}

const LOCAL_DIR = path.join(process.cwd(), 'storage', 'objects');

class LocalStorageProvider implements StorageProviderImpl {
  async putObject(key: string, body: Buffer, opts?: { contentType?: string; metadata?: Record<string, string> }) {
    await fs.mkdir(path.dirname(path.join(LOCAL_DIR, key)), { recursive: true });
    await fs.writeFile(path.join(LOCAL_DIR, key), body, { mode: 0o600 });
  }
  async getObject(key: string) {
    return fs.readFile(path.join(LOCAL_DIR, key));
  }
  async deleteObject(key: string) {
    await fs.unlink(path.join(LOCAL_DIR, key)).catch(() => {});
  }
  async headObject(key: string) {
    try {
      const st = await fs.stat(path.join(LOCAL_DIR, key));
      return { key, exists: true, size: st.size };
    } catch {
      return { key, exists: false };
    }
  }
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

class S3StorageProvider implements StorageProviderImpl {
  private client: S3Client;
  private bucket: string;
  constructor() {
    const endpoint = requireEnv('AWS_ENDPOINT_URL_S3');
    const region = requireEnv('AWS_REGION');
    const accessKeyId = requireEnv('AWS_ACCESS_KEY_ID');
    const secretAccessKey = requireEnv('AWS_SECRET_ACCESS_KEY');
    this.bucket = requireEnv('ACMS_S3_BUCKET');
    this.client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      requestHandler: { requestTimeout: 30000 } as any,
    });
  }
  async putObject(key: string, body: Buffer, opts?: { contentType?: string; metadata?: Record<string, string> }) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: opts?.contentType, Metadata: opts?.metadata }));
  }
  async getObject(key: string) {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const chunks: Buffer[] = [];
    const stream = res.Body as any;
    for await (const c of stream) chunks.push(Buffer.from(c));
    return Buffer.concat(chunks);
  }
  async deleteObject(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
  async headObject(key: string) {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { key, exists: true, size: res.ContentLength, contentType: res.ContentType, metadata: res.Metadata };
    } catch {
      return { key, exists: false };
    }
  }
}

let cached: StorageProviderImpl | null = null;

export function getStorageProvider(): StorageProviderImpl {
  if (cached) return cached;
  const provider = (process.env.ACMS_STORAGE_PROVIDER || 'local') as StorageProvider;
  if (provider === 's3') {
    cached = new S3StorageProvider();
  } else if (provider === 'local') {
    cached = new LocalStorageProvider();
  } else {
    throw new Error(`Unknown ACMS_STORAGE_PROVIDER: ${provider}`);
  }
  return cached;
}

export function resetStorageProvider() { cached = null; }

export function opaqueKey(prefix = 'obj'): string {
  return `${prefix}/${crypto.randomBytes(16).toString('hex')}`;
}
