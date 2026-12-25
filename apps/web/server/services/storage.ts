import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

const MINUTES = 60
export function useStorageBucket() {
  const { s3 } = useRuntimeConfig()
  if (!s3.bucket) throw createError({ statusCode: 503, statusMessage: 'storage_not_configured' })
  const client = new S3Client({
    region: s3.region, endpoint: s3.endpoint || undefined, forcePathStyle: !!s3.endpoint,
    credentials: { accessKeyId: s3.accessKeyId, secretAccessKey: s3.secretAccessKey },
  })
  return {
    /** Il tipo e la dimensione fanno parte della firma: non si può caricare altro. */
    uploadUrl: (key: string, contentType: string, contentLength: number) =>
      getSignedUrl(client, new PutObjectCommand({ Bucket: s3.bucket, Key: key, ContentType: contentType, ContentLength: contentLength }), { expiresIn: 5 * MINUTES, signableHeaders: new Set(['content-type', 'content-length']) }),
    downloadUrl: (key: string) => getSignedUrl(client, new GetObjectCommand({ Bucket: s3.bucket, Key: key }), { expiresIn: 5 * MINUTES }),
    /** Dimensione del file, o undefined se non è arrivato. */
    size: (key: string) => client.send(new HeadObjectCommand({ Bucket: s3.bucket, Key: key })).then(r => r.ContentLength, () => undefined),
    remove: (key: string) => client.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: key })),
  }
}
export const hasStorage = () => !!useRuntimeConfig().s3.bucket
