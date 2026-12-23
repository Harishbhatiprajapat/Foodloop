import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthenticatedUser, CurrentUser, Public, Roles } from '../common';
import { MAX_UPLOAD_BYTES, UploadsService } from './uploads.service';

@ApiTags('uploads')
@ApiBearerAuth()
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  private extractOrigin(req: Request): string {
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    const host = req.get('host');
    return host ? `${proto}://${host}` : '';
  }

  @Post('file')
  @ApiOperation({ summary: 'Validate and upload food photo or verification document' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'File validated and persisted' })
  @ApiResponse({ status: 400, description: 'Invalid file type or binary signature' })
  @ApiResponse({ status: 413, description: 'File exceeds maximum allowed size of 5 MB' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES },
    }),
  )
  uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Query('folder') folder?: string,
    @Query('visibility') visibility?: string,
  ) {
    return this.uploadsService.uploadValidatedFile(file, user, {
      folder,
      visibility,
      baseOrigin: this.extractOrigin(req),
    });
  }

  @Post('files')
  @ApiOperation({ summary: 'Validate and upload up to 6 food images in one request' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('files', 6, {
      limits: { fileSize: MAX_UPLOAD_BYTES },
    }),
  )
  uploadMultipleFiles(
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Query('folder') folder?: string,
    @Query('visibility') visibility?: string,
  ) {
    return this.uploadsService.uploadMultipleFiles(files, user, {
      folder,
      visibility,
      baseOrigin: this.extractOrigin(req),
    });
  }

  @Public()
  @Get('public/:filename')
  @ApiOperation({ summary: 'Serve uploaded food listing or profile image from public storage' })
  async servePublicFile(@Param('filename') filename: string, @Res() res: Response) {
    const file = await this.uploadsService.readPublicFile(filename);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(file.buffer);
  }

  @Roles('DONOR', 'NGO', 'ADMIN')
  @Get('private/:ownerId/:storageType/:docRef')
  @ApiOperation({
    summary: 'Access private verification document (restricted to document owner and ADMIN)',
  })
  async servePrivateDocument(
    @Param('ownerId') ownerId: string,
    @Param('storageType') storageType: string,
    @Param('docRef') docRef: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const resolved = await this.uploadsService.resolvePrivateDocument(
      ownerId,
      storageType,
      docRef,
      user,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    if (resolved.kind === 'redirect') {
      res.redirect(302, resolved.url);
      return;
    }
    res.setHeader('Content-Type', resolved.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${resolved.filename}"`);
    res.send(resolved.buffer);
  }

  @Get('cloudinary-signature')
  @ApiOperation({ summary: 'Generate signed Cloudinary upload parameters for authenticated clients' })
  getSignature(@Query('folder') folder?: string) {
    return this.uploadsService.getCloudinarySignature(folder);
  }
}
