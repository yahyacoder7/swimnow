import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * Mounts interactive Swagger UI at /api/docs and the raw OpenAPI JSON at /api/docs-json.
 *
 * Auth note for frontend developers:
 * - `POST /api/v1/auth/login` sets an httpOnly `sid` cookie (register does NOT set it).
 * - Every other endpoint expects that cookie; Swagger UI is configured with
 *   `withCredentials: true` so "Try it out" sends it from the same browser.
 * - Cookies cannot be typed into the Swagger "Authorize" box (httpOnly), so
 *   log in first in this same tab/browser, then call any protected endpoint.
 */
export function setupSwagger(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('SwimNow API')
    .setDescription(
      [
        'SwimNow social network REST API (base path: /api/v1).',
        '',
        'Authentication: call `POST /api/v1/auth/login` with email + password to receive an httpOnly `sid` cookie. ' +
          'Send that cookie on every other request (browser fetch: `credentials: "include"`). ' +
          '`POST /api/v1/auth/register` creates the account but does not log you in.',
        '',
        'Errors use NestJS shape: `{ statusCode, message, error? }`; ' +
          'Zod validation errors return `{ message: "Validation failed", errors: [{ field, message }] }`.',
      ].join('\n'),
    )
    .setVersion('1.0')
    .addServer('http://localhost:3000')
    .addCookieAuth('sid', {
      type: 'apiKey',
      in: 'cookie',
      description: 'Session cookie set by POST /api/v1/auth/login',
    })
    // Applies to every operation unless overridden with @ApiSecurity([]) on public routes.
    .addSecurityRequirements('cookie')
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      // Send the sid cookie when calling endpoints from Swagger UI ("Try it out").
      withCredentials: true,
      persistAuthorization: true,
      docExpansion: 'none',
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
  });
}
