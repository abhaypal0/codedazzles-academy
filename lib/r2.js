import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client;

function getR2Client() {
  if (client) return client;

  const { S3_ENDPOINT, S3_REGION, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } =
    process.env;

  if (!S3_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error("Missing Backblaze B2 storage credentials.");
  }

  const rawEndpoint = S3_ENDPOINT.trim()
    .replace(/\/+$/, "")
    .replace(/^http:\/\//i, "https://");
  const endpoint = rawEndpoint.startsWith("https://")
    ? rawEndpoint
    : `https://${rawEndpoint}`;

  const detectedRegion =
    S3_REGION?.trim() ||
    endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i)?.[1] ||
    "us-west-004";

  client = new S3Client({
    region: detectedRegion,
    endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID.trim(),
      secretAccessKey: R2_SECRET_ACCESS_KEY.trim(),
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  return client;
}

function getBucket() {
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  if (!bucket) {
    throw new Error("Missing R2_BUCKET_NAME.");
  }
  return bucket;
}

export async function createPresignedUploadUrl(key, contentType) {
  const command = new PutObjectCommand({
    Bucket: getBucket(),
    Key: key,
    ContentType: contentType,
  });

  return getSignedUrl(getR2Client(), command, { expiresIn: 600 });
}

export async function uploadToR2(buffer, key, contentType) {
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );
  return key;
}

export async function getFileBufferFromR2(key) {
  const { Body } = await getR2Client().send(
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
    })
  );
  const bytes = await Body.transformToByteArray();
  return Buffer.from(bytes);
}

export async function deleteFromR2(key) {
  if (!key) return;
  await getR2Client().send(
    new DeleteObjectCommand({
      Bucket: getBucket(),
      Key: key,
    })
  );
}