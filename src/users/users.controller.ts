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
import { SessionGuard } from '../common/guards/session/session.guard';
import { UsersService } from './users.service';
import type { UpdateUserDto } from './dto/update-user.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions } from '../common/uploads/upload-image.options';
import type { AuthedRequest } from '../common/guards/session/session.guard';
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(SessionGuard)
  @Get()
  findAll(@Req() req: AuthedRequest) {
    return this.usersService.findAll(req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Get(':id')
  findOne(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.usersService.findOne(id, req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Req() req: AuthedRequest,
  ) {
    return this.usersService.update(id, req.user!.id, updateUserDto);
  }

  @UseGuards(SessionGuard)
  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.usersService.remove(id, req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Get(':id/posts')
  async getUserPosts(@Param('id') id: string, @Req() req: AuthedRequest) {
    return await this.usersService.getUserPosts(id, req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Patch('me/avatar')
  @UseInterceptors(FileInterceptor('avatar', imageUploadOptions))
  async updateAvatar(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthedRequest,
  ) {
    return this.usersService.updateAvatar(req.user!.id, file);
  }

  @UseGuards(SessionGuard)
  @Patch('me/cover')
  @UseInterceptors(FileInterceptor('cover', imageUploadOptions))
  async updateCover(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthedRequest,
  ) {
    return this.usersService.updateCover(req.user!.id, file);
  }
}
