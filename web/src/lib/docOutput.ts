// 書類を印刷・PDF にする（ライブラリは使うときだけ読み込む）

/** プレビュー用の枠（iframe）の中で動いているか。枠の中では印刷・保存が止められることがある */
export const IN_FRAME = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

/** 画面を2回描き直すまで待つ（書類が描き終わるのを待つため） */
export function nextPaint(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
}

export async function printElement(): Promise<void> {
  await document.fonts.ready;
  await nextPaint();
  window.print();
}

/** 要素を画像にして A4 の PDF に貼り、保存する */
export async function savePdf(el: HTMLElement, filename: string): Promise<void> {
  const [{ toPng }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
  await document.fonts.ready;
  await nextPaint();
  // 画面の外に置いてある要素なので、写すときだけ位置を元に戻す。
  // フォントは別サイトの読み込みが許されないことがあるため埋め込まない（端末の日本語フォントで描く）
  const png = await toPng(el, {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    skipFonts: true,
    width: el.offsetWidth,
    height: el.offsetHeight,
    style: { position: 'static', left: '0', top: '0' },
  });
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const w = pageW - margin * 2;
  const h = (el.offsetHeight / el.offsetWidth) * w;
  // 1ページに入らないときは、ずらしながら次のページにも貼る
  let y = 0;
  for (let page = 0; y < h; page++) {
    if (page > 0) pdf.addPage();
    pdf.addImage(png, 'PNG', margin, margin - y, w, h);
    y += pageH - margin * 2;
  }
  pdf.save(filename);
}

/** ファイル名に使えない文字を除く */
export function safeName(s: string): string {
  return s.replace(/[\\/:*?"<>|#&'%]/g, '').replace(/\s+/g, '_');
}
