/*
 * Code 128, scannable from the screen. Same coding as on the printed SHEET TALLY: a leading letter in set B, the long
 * even run of digits in set C (two digits per symbol); any other text stays in set B.
 */
const CODE128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 '
    + '113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 '
    + '212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 '
    + '133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 '
    + '111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 '
    + '134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 '
    + '114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');

/** Symbol values with start, checksum and stop; null when the text has characters the code cannot carry. */
export function code128Values(text: string): number[] | null {
    if (!text || !/^[\x20-\x7e]+$/.test(text)) return null;
    const values = [104];                                                   // start in set B
    const [, head, digits] = text.match(/^(.*?)((?:\d\d){2,})?$/)!;
    for (const c of head) values.push(c.charCodeAt(0) - 32);
    if (digits) {
        values.push(99);                                                    // switch to set C
        for (let i = 0; i < digits.length; i += 2) values.push(Number(digits.slice(i, i + 2)));
    }
    values.push(values.reduce((sum, v, i) => sum + v * (i || 1), 0) % 103, 106);
    return values;
}

/** The bars as one SVG path and the total width; null when the text cannot be coded. */
export function barcodePath(text: string): {path: string; width: number} | null {
    const values = code128Values(text);
    if (!values) return null;
    let x = 10, path = '';
    values.forEach(v => [...CODE128[v]].forEach((w, i) => {
        if (i % 2 === 0) path += `M${x} 0h${w}v40h-${w}z`;
        x += Number(w);
    }));
    return {path, width: x + 10};
}
