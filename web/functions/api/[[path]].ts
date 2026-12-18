// Cloudflare Pages Functions：/api/* を Workers（tabi-musubi-api）へそのまま中継する。
// 画面と API が同じドメインになるので、ログインの Cookie が「別サイトの Cookie」扱いにならない（iPhone の Safari 対策）。
// 中継先は Pages の環境変数 API_ORIGIN で変えられる（未設定なら本番の Workers）。

interface Env {
  API_ORIGIN?: string;
}

const DEFAULT_API_ORIGIN = 'https://tabi-musubi-api.shotech-office.workers.dev';

export async function onRequest(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.API_ORIGIN ?? DEFAULT_API_ORIGIN);
  // メソッド・ヘッダー（Cookie・Origin を含む）・本文をそのまま渡し、リダイレクトも書き換えずに返す
  return fetch(new Request(target.toString(), request), { redirect: 'manual' });
}
