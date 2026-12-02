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

  const endpoint = S3_ENDPOINT.startsWith("http")
    ? S3_ENDPOINT
    : `https://${S3_ENDPOINT}`;

  client = new S3Client({
    region: S3_REGION || "us-west-004",
    endpoint,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  return client;
}

function getBucket() {
  if (!process.env.R2_BUCKET_NAME) {
    throw new Error("Missing R2_BUCKET_NAME.");
  }
  return process.env.R2_BUCKET_NAME;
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