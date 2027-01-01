// 大型 JSON 的壓縮格式。數字改存「和前一個差多少」，再整包 gzip，下載量大約剩一半，還原後和原本的 JSON 完全相同。
// 由 scripts/pack.mjs 產生；瀏覽器不支援時 main.js 會改讀原本的 JSON。
// 檔案內容（解開 gzip 後）：4 位元組的目錄長度、目錄（JSON）、數字資料。
// 目錄裡的 {$n: [位置, 個數, 倍數, 步長]} 是一串數字，{$l: 長度, v} 是一組長短不一的陣列，
// {$c: 個數, k: {欄位: 值}, h: {欄位: 哪幾筆有}} 是一批同樣欄位的物件，{$o: 編號, v} 是以數字為名的物件。

export function unpack(buffer) {
  const size = new DataView(buffer).getUint32(0, true);
  const root = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const bytes = new Uint8Array(buffer, 4 + size);
  const numbers = ([at, count, scale, step]) => {
    const raw = new Array(count);
    let p = at;
    for (let i = 0; i < count; i++) {
      // 每個位元組放 7 位元，用乘法才放得下超過 32 位元的數字
      let [v, unit, b] = [0, 1, 0];
      do { b = bytes[p++]; v += (b & 127) * unit; unit *= 128; } while (b > 127);
      const d = v % 2 ? -(v + 1) / 2 : v / 2;
      raw[i] = step && i >= step ? raw[i - step] + d : d;
    }
    if (scale > 1) for (let i = 0; i < count; i++) raw[i] /= scale;
    return raw;
  };
  const read = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(read);
    if (v.$n) return numbers(v.$n);
    if (v.$l) { const all = read(v.v); let at = 0; return read(v.$l).map((n) => all.slice(at, at += n)); }
    if (v.$o) { const all = read(v.v); return Object.fromEntries(read(v.$o).map((k, i) => [k, all[i]])); }
    if (v.$c !== undefined) {
      const out = Array.from({ length: v.$c }, () => ({}));
      for (const [key, list] of Object.entries(v.k)) { const all = read(list); const has = v.h[key] && read(v.h[key]); if (has) has.forEach((n, i) => { out[n][key] = all[i]; }); else for (let i = 0; i < out.length; i++) out[i][key] = all[i]; }
      return out;
    }
    const out = {};
    for (const k in v) out[k] = read(v[k]);
    return out;
  };
  return read(root);
}

// 下載並還原。onBytes(收到幾個位元組, 這個檔共幾個) 用來顯示進度
export async function fetchPack(url, onBytes = () => {}) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`讀不到 ${url}`);
  const total = Number(res.headers.get('content-length')) || 0;
  let got = 0;
  onBytes(0, total);
  const counted = res.body.pipeThrough(new TransformStream({ transform(chunk, out) { got += chunk.length; onBytes(got, total); out.enqueue(chunk); } }));
  return unpack(await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
