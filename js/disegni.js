// I disegni dell'app: racchetta e pallina. I colori arrivano dal CSS, così seguono il tema chiaro o scuro.
const LAMA = "M100 6C158 6 194 50 194 104C194 148 170 176 142 190L130 206H70L58 190C30 176 6 148 6 104C6 50 42 6 100 6Z";
const GOMMA = "M100 13C154 13 187 54 187 104C187 141 169 164 146 177H54C31 164 13 141 13 104C13 54 46 13 100 13Z";

// Con un testo (la percentuale) la racchetta è un'informazione e si fa leggere; senza, è solo un ornamento.
export const racchetta = (larga, gomma, testo = "", corpo = 70) => `<svg class="racchetta" width="${larga}" height="${larga * 1.5}" viewBox="0 0 200 300" ${testo ? `role="img" aria-label="${testo}"` : 'aria-hidden="true"'}><path d="${LAMA}" fill="var(--legno)"/><path d="M76 196H124L128 286Q128 296 118 296H82Q72 296 72 286Z" fill="var(--legno)"/><path d="M92 206V292M108 206V292" stroke="var(--legno2)" stroke-width="4"/><path d="${GOMMA}" fill="var(--${gomma})"/>${testo ? `<text x="100" y="${104 + corpo * 0.35}" text-anchor="middle" font-size="${corpo}">${testo}</text>` : ""}</svg>`;

export const pallina = (d) => `<svg class="palla" width="${d}" height="${d}" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="var(--palla)"/><path d="M20 1A19 19 0 0 1 20 39A26 26 0 0 0 20 1Z" fill="#000" opacity=".13"/></svg>`;
