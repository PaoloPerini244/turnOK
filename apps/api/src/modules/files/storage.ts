import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export type Bucket = 'public' | 'private';

/** Dónde viven los bytes de los archivos (R2 en la nube; en memoria en los tests). */
export interface FileStorage {
  /** URL prefirmada de 10 minutos para subir una sola clave, con tipo y tamaño fijados. */
  presignPut(
    bucket: Bucket,
    key: string,
    contentType: string,
    sizeBytes: number,
  ): Promise<{ url: string; headers: Record<string, string> }>;
  /** URL firmada de 5 minutos para ver un archivo del bucket privado. */
  presignGet(
    key: string,
    options: { contentType: string; disposition: 'inline' | 'attachment' },
  ): Promise<string>;
  get(bucket: Bucket, key: string): Promise<Buffer | null>;
  put(bucket: Bucket, key: string, body: Buffer, contentType: string): Promise<void>;
  delete(bucket: Bucket, key: string): Promise<void>;
  /** URL pública de un archivo del bucket público. */
  publicUrl(key: string): string;
}

const UPLOAD_URL_TTL_S = 10 * 60;
const VIEW_URL_TTL_S = 5 * 60;

export interface R2Config {
  R2_ACCOUNT_ID: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  R2_BUCKET_PUBLIC: string;
  R2_BUCKET_PRIVATE: string;
  R2_PUBLIC_BASE_URL: string;
}

/** Cloudflare R2 por su API compatible con S3. */
export function createR2Storage(config: R2Config): FileStorage {
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.R2_ACCESS_KEY_ID,
      secretAccessKey: config.R2_SECRET_ACCESS_KEY,
    },
  });
  const name = (bucket: Bucket) =>
    bucket === 'public' ? config.R2_BUCKET_PUBLIC : config.R2_BUCKET_PRIVATE;

  return {
    async presignPut(bucket, key, contentType, sizeBytes) {
      const command = new PutObjectCommand({
        Bucket: name(bucket),
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
      });
      const url = await getSignedUrl(client, command, {
        expiresIn: UPLOAD_URL_TTL_S,
        signableHeaders: new Set(['content-type', 'content-length']),
      });
      return { url, headers: { 'Content-Type': contentType } };
    },
    presignGet(key, { contentType, disposition }) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: config.R2_BUCKET_PRIVATE,
          Key: key,
          ResponseContentType: contentType,
          ResponseContentDisposition: disposition,
          ResponseCacheControl: 'private, no-store',
        }),
        { expiresIn: VIEW_URL_TTL_S },
      );
    },
    async get(bucket, key) {
      try {
        const out = await client.send(new GetObjectCommand({ Bucket: name(bucket), Key: key }));
        return out.Body ? Buffer.from(await out.Body.transformToByteArray()) : null;
      } catch (err) {
        if ((err as { name?: string }).name === 'NoSuchKey') return null;
        throw err;
      }
    },
    async put(bucket, key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: name(bucket),
          Key: key,
          Body: body,
          ContentType: contentType,
          ContentDisposition: 'inline',
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
    },
    async delete(bucket, key) {
      await client.send(new DeleteObjectCommand({ Bucket: name(bucket), Key: key }));
    },
    publicUrl: (key) => `${config.R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`,
  };
}

/** Para los tests: guarda los bytes en un Map. */
export function createMemoryStorage(baseUrl = 'https://files.test'): FileStorage & {
  objects: Map<string, Buffer>;
} {
  const objects = new Map<string, Buffer>();
  const id = (bucket: Bucket, key: string) => `${bucket}/${key}`;
  return {
    objects,
    presignPut: (bucket, key, contentType) =>
      Promise.resolve({
        url: `${baseUrl}/upload/${id(bucket, key)}`,
        headers: { 'Content-Type': contentType },
      }),
    presignGet: (key, { disposition }) =>
      Promise.resolve(`${baseUrl}/view/${id('private', key)}?disposition=${disposition}`),
    get: (bucket, key) => Promise.resolve(objects.get(id(bucket, key)) ?? null),
    put: (bucket, key, body) => {
      objects.set(id(bucket, key), body);
      return Promise.resolve();
    },
    delete: (bucket, key) => {
      objects.delete(id(bucket, key));
      return Promise.resolve();
    },
    publicUrl: (key) => `${baseUrl}/${key}`,
  };
}
