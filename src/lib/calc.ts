/* + - x / and brackets with the usual precedence; a small parser, never eval(). NaN = malformed. */
const CALC_OPS: Record<string, string> = {'÷': '/', '×': '*', '−': '-', '+': '+'};
export function calculate(expr: string): number {
    const tokens = expr.replace(/[÷×−]/g, c => CALC_OPS[c]).match(/\d*\.?\d+|[-+*/()]/g) ?? ([] as string[]);
    let i = 0;
    const peek = () => tokens[i];
    const next = () => tokens[i++];
    function primary(): number {
        const tok = next();
        if (tok === '-') return -primary();
        if (tok === '+') return primary();
        if (tok === '(') {
            const v = sum();
            if (next() !== ')') throw new Error('bracket');
            return v;
        }
        const n = Number(tok);
        if (tok === undefined || Number.isNaN(n)) throw new Error('number');
        return n;
    }
    function product(): number {
        let v = primary();
        while (peek() === '*' || peek() === '/') v = next() === '*' ? v * primary() : v / primary();
        return v;
    }
    function sum(): number {
        let v = product();
        while (peek() === '+' || peek() === '-') v = next() === '+' ? v + product() : v - product();
        return v;
    }
    try {
        if (!tokens.length) return 0;
        const v = sum();
        return i === tokens.length && Number.isFinite(v) ? Math.round(v * 1e9) / 1e9 : NaN;
    } catch (e) {
        return NaN;
    }
}
