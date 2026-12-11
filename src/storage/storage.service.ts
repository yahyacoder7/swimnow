import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { S3ServiceException } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { PutBucketPolicyCommand } from '@aws-sdk/client-s3';
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly client: S3Client;
  private readonly mediaBucket: string;
  private readonly avatarBucket: string;
  private readonly publicUrl: string;
  private readonly logger = new Logger(StorageService.name);
  constructor(private readonly configService: ConfigService) {
    const endpoint = this.configService.get<string>('MINIO_ENDPOINT')!;
    const accessKeyId = this.configService.get<string>('MINIO_ROOT_USER')!;
    const secretAccessKey = this.configService.get<string>(
      'MINIO_ROOT_PASSWORD',
    )!;
    this.mediaBucket = this.configService.get<string>('MINIO_BUCKET_MEDIA')!;
    this.avatarBucket = this.configService.get<string>('MINIO_BUCKET_AVATARS')!;
    this.publicUrl = this.configService.get<string>('MINIO_PUBLIC_URL')!;

    this.client = new S3Client({
      endpoint,
      region: 'us-east-1',
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  async createBucket(bucketName: string) {
    try {
      await this.client.send(new CreateBucketCommand({ Bucket: bucketName }));
    } catch (e) {
      if (
        e instanceof S3ServiceException &&
        e.$metadata.httpStatusCode === 409
      ) {
        this.logger.error(`Bucket ${bucketName} already exists.`);
      } else {
        this.logger.error(`Error creating bucket ${bucketName}:`, e);
      }
    }
  }
  async makeBucketPublic(bucket: string) {
    await this.client.send(
      new PutBucketPolicyCommand({
        Bucket: bucket,
        Policy: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { AWS: ['*'] },
              Action: ['s3:GetObject'],
              Resource: [`arn:aws:s3:::${bucket}/*`],
            },
          ],
        }),
      }),
    );
    this.logger.log(`Bucket ${bucket} set to public-read`);
  }
  async onModuleInit() {
    const buckets = [this.mediaBucket, this.avatarBucket];

    for (const bucket of buckets) {
      try {
        await this.client.send(new HeadBucketCommand({ Bucket: bucket }));
      } catch (e) {
        if (
          e instanceof S3ServiceException &&
          e.$metadata.httpStatusCode === 404
        ) {
          this.logger.error(`Bucket ${bucket} does not exist. Creating...`);
          await this.createBucket(bucket);
          this.logger.log(`Bucket ${bucket} created successfully.`);
        } else {
          throw new Error(`Error checking bucket ${bucket}: ${e}`);
        }

      }
        await this.makeBucketPublic(bucket);
    }
  }

  // Uploads a file to the specified bucket with the given key and content type.
  async uploadFile(
    bucket: string,
    key: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    );
  }

  async delete(bucket: string, key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
  }

  // Get URL: construct public URL (no API call)
  getPublicUrl(bucket: string, key: string): string {
    const url = `${this.publicUrl}/${bucket}/${key}`;
    return url;
  }
}
