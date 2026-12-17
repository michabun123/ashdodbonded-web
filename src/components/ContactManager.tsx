import {useApp, useT} from '../store';
import {Icon} from './ui';

/** An item closed with a condition stays yellow and says whom to talk to; the name comes from the report when it is filled. */
export function ContactManager() {
    const name = useApp(s => s.form.text.workManager.trim()), t = useT();
    return <span className="contact-mgr"><Icon name="support_agent"/><span>{t('contactManager')}{name && <>: <b dir="auto">{name}</b></>}</span></span>;
}
