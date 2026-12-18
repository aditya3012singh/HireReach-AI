import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import {
  getFeedScanState,
  getStorageBackendName,
  saveFeedScanState,
} from '@/lib/storage';
import { ScannedFeedPost } from '@/types';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-hirereach-key',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const authErr = requireAppAuth(req, CORS_HEADERS);
  if (authErr) return authErr;

  try {
    const state = await getFeedScanState();
    return NextResponse.json(
      { ...state, storageBackend: getStorageBackendName() },
      { headers: CORS_HEADERS }
    );
  } catch (error: unknown) {
    console.error('Error reading feed scan state:', error);
    return NextResponse.json(
      { error: 'Failed to load feed queue' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req, CORS_HEADERS);
  if (authErr) return authErr;

  try {
    const body = (await req.json()) as {
      items?: ScannedFeedPost[];
    };
    const incoming = Array.isArray(body.items) ? body.items : [];
    const state = await getFeedScanState();
    const dismissedSet = new Set(state.dismissedIds);
    const byId = new Map(state.queue.map((i) => [i.id, i]));

    for (const item of incoming) {
      if (item && typeof item.id === 'string' && !dismissedSet.has(item.id) && !byId.has(item.id)) {
        byId.set(item.id, {
          ...item,
          text: typeof item.text === 'string' ? item.text.slice(0, 6000) : '',
          snippet: typeof item.snippet === 'string' ? item.snippet.slice(0, 200) : '',
        });
      }
    }

    const nextState = {
      queue: Array.from(byId.values()).slice(0, 60),
      dismissedIds: state.dismissedIds,
    };
    await saveFeedScanState(nextState);

    return NextResponse.json(
      { ...nextState, storageBackend: getStorageBackendName() },
      { headers: CORS_HEADERS }
    );
  } catch (error: unknown) {
    console.error('Error saving feed scan items:', error);
    return NextResponse.json(
      { error: 'Failed to save feed queue' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const authErr = requireAppAuth(req, CORS_HEADERS);
  if (authErr) return authErr;

  try {
    const clearAll = req.nextUrl.searchParams.get('clear') === '1';
    const id = req.nextUrl.searchParams.get('id');

    if (clearAll) {
      const cleared = { queue: [], dismissedIds: [] };
      await saveFeedScanState(cleared);
      return NextResponse.json(
        { ...cleared, storageBackend: getStorageBackendName() },
        { headers: CORS_HEADERS }
      );
    }

    if (!id) {
      return NextResponse.json(
        { error: 'Missing id or clear=1' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const state = await getFeedScanState();
    const nextState = {
      queue: state.queue.filter((item) => item.id !== id),
      dismissedIds: Array.from(new Set([...state.dismissedIds, id])).slice(-300),
    };
    await saveFeedScanState(nextState);

    return NextResponse.json(
      { ...nextState, storageBackend: getStorageBackendName() },
      { headers: CORS_HEADERS }
    );
  } catch (error: unknown) {
    console.error('Error deleting from feed scan state:', error);
    return NextResponse.json(
      { error: 'Failed to update feed queue' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
