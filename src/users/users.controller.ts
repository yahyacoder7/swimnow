import {
  Controller,
  Get,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Req,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SessionGuard } from '../common/guards/session/session.guard';
import { UsersService } from './users.service';
import type { UpdateUserDto } from './dto/update-user.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions } from '../common/uploads/upload-image.options';
import type { AuthedRequest } from '../common/guards/session/session.guard';
import {
  ApiCommonErrors,
  ApiJsonResponse,
  ApiUploadBody,
  ResponseSchemas,
} from '../docs/api-schemas';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(SessionGuard)
  @Get()
  @ApiOperation({
    summary: 'Get the current user profile',
    description:
      "Returns the authenticated user's own profile (self-only). Photos (`profilePhoto`, `coverPhoto`) are hydrated to public URLs. Response does not include `firstName`, `lastName`, or `updatedAt`.",
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.HydratedSelfUser,
    'Current user profile (hydrated photo URLs).',
  )
  @ApiCommonErrors([401, 404])
  findAll(@Req() req: AuthedRequest) {
    return this.usersService.findAll(req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Get(':id')
  @ApiOperation({
    summary: 'Get a user profile by ID',
    description:
      "Returns a user profile by ID. Self-only: the requester must match `:id` (otherwise 403). Photos are hydrated to public URLs. Response does not include `firstName`, `lastName`, or `updatedAt`.",
  })
  @ApiParam({ name: 'id', description: 'Target user ID (must be the authenticated user).' })
  @ApiJsonResponse(
    200,
    ResponseSchemas.HydratedSelfUser,
    'User profile (hydrated photo URLs).',
  )
  @ApiCommonErrors([401, 403, 404])
  findOne(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.usersService.findOne(id, req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Patch(':id')
  @ApiOperation({
    summary: 'Update a user profile',
    description:
      "Partially updates a user profile. Self-only: the requester must match `:id` (otherwise 403). Note: this route does NOT use ZodValidationPipe at runtime; the body is accepted as-is by the controller (validation is documented here for frontend guidance only). Returns the updated user with hydrated photo URLs.",
  })
  @ApiParam({ name: 'id', description: 'Target user ID (must be the authenticated user).' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        firstName: { type: 'string' },
        lastName: { type: 'string' },
        email: { type: 'string', format: 'email' },
        password: { type: 'string', minLength: 6 },
        bio: { type: 'string', nullable: true },
      },
    },
    description:
      'Partial user fields (note: no runtime Zod validation on this route).',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.HydratedSelfUser,
    'Updated user profile (hydrated photo URLs).',
  )
  @ApiCommonErrors([401, 403, 404, 409])
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Req() req: AuthedRequest,
  ) {
    return this.usersService.update(id, req.user!.id, updateUserDto);
  }

  @UseGuards(SessionGuard)
  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a user account',
    description:
      "Deletes a user account. Self-only: the requester must match `:id` (otherwise 403). Returns the deleted user record with photos hydrated to public URLs.",
  })
  @ApiParam({ name: 'id', description: 'Target user ID (must be the authenticated user).' })
  @ApiJsonResponse(
    200,
    ResponseSchemas.HydratedSelfUser,
    'Deleted user (hydrated photo URLs).',
  )
  @ApiCommonErrors([401, 403, 404])
  remove(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.usersService.remove(id, req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Get(':id/posts')
  @ApiOperation({
    summary: "List a user's posts",
    description:
      "Returns posts authored by the given user. Self-only: the requester must match `:id` (otherwise 403). Returns raw post records (no nested `user`, no `media`, no hydrated URLs, no counts) — fields are the base post columns only.",
  })
  @ApiParam({ name: 'id', description: 'Target user ID (must be the authenticated user).' })
  @ApiJsonResponse(
    200,
    ResponseSchemas.PostBase,
    'Array of raw post records for the user.',
    true,
  )
  @ApiCommonErrors([401, 403])
  async getUserPosts(@Param('id') id: string, @Req() req: AuthedRequest) {
    return await this.usersService.getUserPosts(id, req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Patch('me/avatar')
  @UseInterceptors(FileInterceptor('avatar', imageUploadOptions))
  @ApiOperation({
    summary: 'Upload/update my avatar',
    description:
      "Uploads a new avatar image for the authenticated user. Multipart form-data with a single image file in the `avatar` field (image/*, max 5 MB, enforced by `FileInterceptor('avatar', imageUploadOptions)`). Returns the public avatar URL as a plain string.",
  })
  @ApiUploadBody('avatar', { description: 'Avatar image file (field: `avatar`, image/*, max 5 MB).' })
  @ApiResponse({
    status: 200,
    description: 'Public avatar URL.',
    schema: {
      type: 'string',
      example: 'http://localhost:9000/avatars/cmy39plpa0000zova2bqebmyw/abc.jpg',
    },
  })
  @ApiCommonErrors([400, 401, 413])
  async updateAvatar(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthedRequest,
  ) {
    return this.usersService.updateAvatar(req.user!.id, file);
  }

  @UseGuards(SessionGuard)
  @Patch('me/cover')
  @UseInterceptors(FileInterceptor('cover', imageUploadOptions))
  @ApiOperation({
    summary: 'Upload/update my cover photo',
    description:
      "Uploads a new cover photo for the authenticated user. Multipart form-data with a single image file in the `cover` field (image/*, max 5 MB, enforced by `FileInterceptor('cover', imageUploadOptions)`). Returns the public cover photo URL as a plain string.",
  })
  @ApiUploadBody('cover', { description: 'Cover image file (field: `cover`, image/*, max 5 MB).' })
  @ApiResponse({
    status: 200,
    description: 'Public cover photo URL.',
    schema: {
      type: 'string',
      example: 'http://localhost:9000/avatars/cmy39plpa0000zova2bqebmyw/cover.jpg',
    },
  })
  @ApiCommonErrors([400, 401, 413])
  async updateCover(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthedRequest,
  ) {
    return this.usersService.updateCover(req.user!.id, file);
  }
}
