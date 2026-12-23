import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { randomBytes } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { AuthenticatedUser } from '../common';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_MIME_TYPES = new Set([...ALLOWED_IMAGE_MIME_TYPES, 'application/pdf']);

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const EXTENSION_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const SAFE_TOKEN_REGEX = /^[a-zA-Z0-9._-]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class UploadsService {
  private readonly cloudinaryConfigured: boolean;
  private readonly storageRoot = path.resolve(process.cwd(), 'uploads_storage');

  constructor(private readonly configService: ConfigService) {
    const cloudName = this.configService.get<string>('app.cloudinaryCloudName', '');
    const apiKey = this.configService.get<string>('app.cloudinaryApiKey', '');
    const apiSecret = this.configService.get<string>('app.cloudinaryApiSecret', '');
    this.cloudinaryConfigured =
      this.isRealValue(cloudName) && this.isRealValue(apiKey) && this.isRealValue(apiSecret);

    if (this.cloudinaryConfigured) {
      cloudinary.config({
        cloud_name: cloudName.trim(),
        api_key: apiKey.trim(),
        api_secret: apiSecret.trim(),
        secure: true,
      });
    }
  }

  private isRealValue(value: string): boolean {
    const trimmed = value.trim();
    return Boolean(trimmed && !trimmed.toLowerCase().startsWith('your_'));
  }

  private hasValidMagicBytes(buffer: Buffer, mimeType: string): boolean {
    if (!buffer || buffer.length < 4) return false;
    if (mimeType === 'image/jpeg') {
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    }
    if (mimeType === 'image/webp') {
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    if (mimeType === 'application/pdf') {
      return buffer.subarray(0, 4).toString('ascii') === '%PDF';
    }
    return false;
  }

  validateFile(file: Express.Multer.File, imagesOnly = false) {
    if (!file) {
      throw new BadRequestException('A file is required under the "file" field');
    }
    const allowedSet = imagesOnly ? ALLOWED_IMAGE_MIME_TYPES : ALLOWED_MIME_TYPES;
    if (!allowedSet.has(file.mimetype)) {
      throw new BadRequestException(
        imagesOnly
          ? `Unsupported image type "${file.mimetype}". Allowed types: JPEG, PNG, WEBP.`
          : `Unsupported file type "${file.mimetype}". Allowed types: JPEG, PNG, WEBP, PDF.`,
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Uploaded file exceeds maximum allowed size of 5 MB.');
    }
    if (!this.hasValidMagicBytes(file.buffer, file.mimetype)) {
      throw new BadRequestException(
        'File binary signature does not match the declared MIME type.',
      );
    }
  }

  private normalizeBaseOrigin(origin?: string): string {
    if (origin && /^https?:\/\//i.test(origin)) {
      return origin.replace(/\/$/, '');
    }
    const port = this.configService.get<number>('app.port', 4000);
    return `http://localhost:${port}`;
  }

  async uploadValidatedFile(
    file: Express.Multer.File,
    actor: AuthenticatedUser,
    options?: { folder?: string; visibility?: string; baseOrigin?: string },
  ) {
    const cleanFolderName = (options?.folder || 'general').replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const isPrivate =
      options?.visibility === 'private' ||
      cleanFolderName === 'verification-documents' ||
      cleanFolderName === 'documents';

    if (isPrivate && !['DONOR', 'NGO', 'ADMIN'].includes(actor.role)) {
      throw new ForbiddenException(
        'Only donors, NGOs, and administrators can upload private verification documents.',
      );
    }

    this.validateFile(file, !isPrivate);

    const apiPrefix = this.configService.get<string>('app.apiPrefix', 'api/v1').replace(/^\/|\/$/g, '');
    const baseOrigin = this.normalizeBaseOrigin(options?.baseOrigin);
    const ext = MIME_TO_EXTENSION[file.mimetype] || 'bin';
    const uniqueFilename = `${Date.now()}-${randomBytes(8).toString('hex')}.${ext}`;

    if (!this.cloudinaryConfigured) {
      if (isPrivate) {
        const ownerDir = path.join(this.storageRoot, 'private', actor.id);
        await fs.mkdir(ownerDir, { recursive: true });
        await fs.writeFile(path.join(ownerDir, uniqueFilename), file.buffer);
        const privateUrl = `${baseOrigin}/${apiPrefix}/uploads/private/${actor.id}/local/${uniqueFilename}`;
        return {
          uploaded: true,
          storage: 'LOCAL_PRIVATE_STORAGE',
          visibility: 'private',
          url: privateUrl,
          originalName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
        };
      }

      const publicDir = path.join(this.storageRoot, 'public');
      await fs.mkdir(publicDir, { recursive: true });
      await fs.writeFile(path.join(publicDir, uniqueFilename), file.buffer);
      const publicUrl = `${baseOrigin}/${apiPrefix}/uploads/public/${uniqueFilename}`;
      return {
        uploaded: true,
        storage: 'LOCAL_PUBLIC_STORAGE',
        visibility: 'public',
        url: publicUrl,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
      };
    }

    const baseFolder = this.configService.get<string>('app.cloudinaryFolder', 'foodloop');
    const safeFolder = `${baseFolder}/${cleanFolderName}${isPrivate ? `/${actor.id}` : ''}`;
    const resourceType = file.mimetype === 'application/pdf' ? 'raw' : 'image';

    let result: any;
    try {
      result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: safeFolder,
            resource_type: resourceType,
            type: isPrivate ? 'authenticated' : 'upload',
            use_filename: true,
            unique_filename: true,
          },
          (err, res) => {
            if (err) reject(err);
            else resolve(res);
          },
        );
        stream.end(file.buffer);
      });
    } catch {
      throw new BadGatewayException('Cloud media upload failed. Please try again.');
    }

    if (isPrivate) {
      const encodedRef = Buffer.from(`${resourceType}:${result.public_id}`, 'utf8').toString(
        'base64url',
      );
      const authorizedUrl = `${baseOrigin}/${apiPrefix}/uploads/private/${actor.id}/cld/${encodedRef}.${ext}`;
      return {
        uploaded: true,
        storage: 'CLOUDINARY_PRIVATE',
        visibility: 'private',
        url: authorizedUrl,
        publicId: result.public_id,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
      };
    }

    return {
      uploaded: true,
      storage: 'CLOUDINARY',
      visibility: 'public',
      url: result.secure_url,
      publicId: result.public_id,
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    };
  }

  async uploadMultipleFiles(
    files: Express.Multer.File[],
    actor: AuthenticatedUser,
    options?: { folder?: string; visibility?: string; baseOrigin?: string },
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one file must be provided under the "files" field');
    }
    const uploaded = await Promise.all(
      files.map((f) => this.uploadValidatedFile(f, actor, options)),
    );
    return {
      files: uploaded,
      urls: uploaded.map((item) => item.url),
    };
  }

  async readPublicFile(filename: string) {
    if (!SAFE_TOKEN_REGEX.test(filename) || filename.includes('..')) {
      throw new BadRequestException('Invalid file identifier');
    }
    const fullPath = path.join(this.storageRoot, 'public', path.basename(filename));
    try {
      const buffer = await fs.readFile(fullPath);
      const ext = path.extname(filename).replace('.', '').toLowerCase();
      return {
        buffer,
        mimeType: EXTENSION_TO_MIME[ext] || 'application/octet-stream',
        filename: path.basename(filename),
      };
    } catch {
      throw new NotFoundException('Uploaded image not found');
    }
  }

  async resolvePrivateDocument(
    ownerId: string,
    storageType: string,
    docRef: string,
    actor: AuthenticatedUser,
  ): Promise<
    | { kind: 'buffer'; buffer: Buffer; mimeType: string; filename: string }
    | { kind: 'redirect'; url: string }
  > {
    if (!UUID_REGEX.test(ownerId) || !SAFE_TOKEN_REGEX.test(docRef) || docRef.includes('..')) {
      throw new BadRequestException('Invalid document reference');
    }

    if (actor.role !== 'ADMIN' && actor.id !== ownerId) {
      throw new ForbiddenException(
        'Access to private verification documents is restricted to the owner and authorized administrators.',
      );
    }

    if (storageType === 'local') {
      const cleanName = path.basename(docRef);
      const fullPath = path.join(this.storageRoot, 'private', ownerId, cleanName);
      try {
        const buffer = await fs.readFile(fullPath);
        const ext = path.extname(cleanName).replace('.', '').toLowerCase();
        return {
          kind: 'buffer',
          buffer,
          mimeType: EXTENSION_TO_MIME[ext] || 'application/octet-stream',
          filename: cleanName,
        };
      } catch {
        throw new NotFoundException('Verification document not found');
      }
    }

    if (storageType === 'cld' && this.cloudinaryConfigured) {
      const dotIdx = docRef.lastIndexOf('.');
      const encodedPart = dotIdx > 0 ? docRef.slice(0, dotIdx) : docRef;
      const ext = dotIdx > 0 ? docRef.slice(dotIdx + 1) : '';
      const decoded = Buffer.from(encodedPart, 'base64url').toString('utf8');
      const sepIdx = decoded.indexOf(':');
      if (sepIdx <= 0) {
        throw new BadRequestException('Malformed private document reference');
      }
      const resourceType = decoded.slice(0, sepIdx) === 'raw' ? 'raw' : 'image';
      const publicId = decoded.slice(sepIdx + 1);
      const expiresAt = Math.floor(Date.now() / 1000) + 120;
      const signedUrl = cloudinary.utils.private_download_url(publicId, ext, {
        resource_type: resourceType,
        type: 'authenticated',
        expires_at: expiresAt,
      });
      return { kind: 'redirect', url: signedUrl };
    }

    throw new NotFoundException('Private document storage target is unavailable');
  }

  getCloudinarySignature(folder = 'general') {
    if (!this.cloudinaryConfigured) {
      return {
        configured: false,
        message: 'Cloudinary credentials not configured in environment variables.',
      };
    }
    const timestamp = Math.round(Date.now() / 1000);
    const baseFolder = this.configService.get<string>('app.cloudinaryFolder', 'foodloop');
    const cleanFolder = `${baseFolder}/${folder.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder: cleanFolder },
      this.configService.get<string>('app.cloudinaryApiSecret', ''),
    );

    return {
      configured: true,
      cloudName: this.configService.get<string>('app.cloudinaryCloudName', ''),
      apiKey: this.configService.get<string>('app.cloudinaryApiKey', ''),
      timestamp,
      folder: cleanFolder,
      signature,
    };
  }
}
