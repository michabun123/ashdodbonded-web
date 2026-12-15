import {useEffect, useState} from 'react';

/** True while the header should be away: it slides out on the way down and returns with the first move up. */
export function useSlideHeader(): boolean {
    const [away, setAway] = useState(false);
    useEffect(() => {
        let last = window.scrollY;
        const onScroll = () => {
            const y = Math.max(0, window.scrollY);                            // iPhone bounces below zero
            if (y >= 80 && Math.abs(y - last) < 8) return;                    // ignore a shaking finger
            setAway(y >= 80 && y > last);
            last = y;
        };
        window.addEventListener('scroll', onScroll, {passive: true});
        return () => window.removeEventListener('scroll', onScroll);
    }, []);
    return away;
}
