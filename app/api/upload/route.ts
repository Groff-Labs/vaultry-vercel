/**
 * Issues a short-lived token so the browser uploads the photo straight to
 * private Blob storage. The photo never passes through a function, so the
 * 4.5 MB function body limit doesn't apply, and only a signed-in session
 * gets a token.
 */
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextResponse } from 'next/server';
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from '@/lib/photos';
import { hasSession } from '@/lib/session';

export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!(await hasSession())) throw new Error('Sign in first');
        if (!pathname.startsWith('snap/')) throw new Error('Unexpected upload path');
        return {
          allowedContentTypes: PHOTO_TYPES,
          maximumSizeInBytes: PHOTO_MAX_BYTES,
          addRandomSuffix: true,
        };
      },
      // No onUploadCompleted: the run starts from the browser once the upload
      // resolves, and without it Blob never calls back (a callback wouldn't
      // carry CloudFront's origin header, so proxy.ts would refuse it).
    });
    return NextResponse.json(json);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
