import {useEffect, useState} from 'react';
import {useT} from '../store';
import {Icon} from './ui';

const behavior = (): ScrollBehavior => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

/** Up / down arrows: one tap to the top or the bottom of a long page. Hidden when the page fits the screen. */
export function ScrollArrows() {
    const [can, setCan] = useState({up: false, down: false});
    const t = useT();
    useEffect(() => {
        const look = () => {
            const up = window.scrollY > 120;
            const down = document.documentElement.scrollHeight - window.innerHeight - window.scrollY > 120;
            setCan(c => c.up === up && c.down === down ? c : {up, down});
        };
        look();
        const size = new ResizeObserver(look);
        size.observe(document.body);
        window.addEventListener('scroll', look, {passive: true});
        window.addEventListener('resize', look);
        return () => {
            size.disconnect();
            window.removeEventListener('scroll', look);
            window.removeEventListener('resize', look);
        };
    }, []);
    if (!can.up && !can.down) return null;
    return <div className="scroll-arrows">
        <button type="button" disabled={!can.up} title={t('goTop')} aria-label={t('goTop')}
                onClick={() => window.scrollTo({top: 0, behavior: behavior()})}><Icon name="keyboard_arrow_up"/></button>
        <button type="button" disabled={!can.down} title={t('goBottom')} aria-label={t('goBottom')}
                onClick={() => window.scrollTo({top: document.documentElement.scrollHeight, behavior: behavior()})}><Icon name="keyboard_arrow_down"/></button>
    </div>;
}
