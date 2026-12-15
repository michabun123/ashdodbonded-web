import {Admin} from './components/Admin';
import {CalcDialog, useCalcTarget} from './components/Calc';
import {Drawer} from './components/Drawer';
import {GuideDialog} from './components/Guide';
import {ItemDialog} from './components/ItemDialog';
import {LoadDialog} from './components/LoadDialog';
import {Login} from './components/Login';
import {MailDialog} from './components/Mail';
import {PhotoViewer} from './components/Photos';
import {ReportForm} from './components/ReportForm';
import {ScrollArrows} from './components/ScrollArrows';
import {SheetView} from './components/SheetView';
import {TopBar} from './components/TopBar';
import {Footer, Icon, Snackbar} from './components/ui';
import {set, useApp, useT} from './store';

export function App() {
    const ready = useApp(s => s.ready), me = useApp(s => s.me), online = useApp(s => s.online);
    const dialog = useApp(s => s.dialog), viewing = useApp(s => s.viewing);
    const t = useT();
    useCalcTarget();
    if (!me) return ready ? <><Login/><Snackbar/></> : null;
    return <>
        <TopBar/>
        {!online && <div className="offline-banner"><Icon name="cloud_off"/> <span>{t('offline')}</span></div>}
        <div className="layout">
            <Drawer/>
            <main className="content"><Documents/><Footer/></main>
        </div>
        <ScrollArrows/>
        {dialog === 'item' && <ItemDialog/>}
        {dialog === 'load' && <LoadDialog/>}
        {dialog === 'admin' && <Admin/>}
        {dialog === 'mail' && <MailDialog/>}
        {dialog === 'calc' && <CalcDialog/>}
        {dialog === 'guide' && <GuideDialog/>}
        {viewing && <PhotoViewer photo={viewing}/>}
        <Snackbar/>
    </>;
}

/** The two documents of one container. */
function Documents() {
    const hasSheet = useApp(s => !!s.current?.sheet), view = useApp(s => s.view);
    const t = useT();
    if (!hasSheet) return <ReportForm/>;
    return <>
        <nav className="doc-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={view === 'sheet'} onClick={() => set({view: 'sheet'})}><Icon name="dashboard"/><span>{t('sheetTally')}</span></button>
            <button type="button" role="tab" aria-selected={view === 'report'} onClick={() => set({view: 'report'})}><Icon name="assignment"/><span>{t('tallyReport')}</span></button>
        </nav>
        {view === 'sheet' ? <SheetView/> : <ReportForm/>}
    </>;
}
