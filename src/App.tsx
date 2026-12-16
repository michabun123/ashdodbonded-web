import {openDialog} from './actions';
import {AddLoadDialog} from './components/AddLoadDialog';
import {Admin} from './components/Admin';
import {ApproveDialog} from './components/ApproveDialog';
import {CalcDialog, useCalcTarget} from './components/Calc';
import {Drawer} from './components/Drawer';
import {GuideDialog} from './components/Guide';
import {FinishDialog} from './components/FinishDialog';
import {IssueDialog} from './components/IssueDialog';
import {ItemDialog} from './components/ItemDialog';
import {LoadDialog} from './components/LoadDialog';
import {Login} from './components/Login';
import {MailDialog} from './components/Mail';
import {RecognizeDialog} from './components/RecognizeDialog';
import {PhotoViewer} from './components/Photos';
import {ReportForm} from './components/ReportForm';
import {ScrollArrows} from './components/ScrollArrows';
import {SheetView} from './components/SheetView';
import {TopBar} from './components/TopBar';
import {Footer, Icon, Snackbar} from './components/ui';
import {set, useApp, useT} from './store';

export function App() {
    const ready = useApp(s => s.ready), me = useApp(s => s.me), online = useApp(s => s.online);
    const dialog = useApp(s => s.dialog), viewing = useApp(s => s.viewing), approving = useApp(s => s.approving[0]);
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
        {dialog === 'addLoad' && <AddLoadDialog/>}
        {dialog === 'issue' && <IssueDialog/>}
        {dialog === 'finish' && <FinishDialog/>}
        {dialog === 'recognize' && <RecognizeDialog/>}
        {dialog === 'load' && <LoadDialog/>}
        {dialog === 'admin' && <Admin/>}
        {dialog === 'mail' && <MailDialog/>}
        {dialog === 'calc' && <CalcDialog/>}
        {dialog === 'guide' && <GuideDialog/>}
        {approving !== undefined && <ApproveDialog key={approving} line={approving}/>}
        {viewing && <PhotoViewer photo={viewing}/>}
        <Snackbar/>
    </>;
}

/** First thing on the page when nothing is open: the menu is closed on a phone, so the way to load a sheet must be here. */
function StartCard() {
    const t = useT();
    return <section className="start-card">
        <span className="start-icon"><Icon name="document_scanner"/></span>
        <div><h2>{t('startTitle')}</h2><p>{t('startText')}</p></div>
        <button type="button" className="btn" onClick={() => openDialog('load')}><Icon name="post_add"/> <span>{t('loadSheet')}</span></button>
    </section>;
}

/** The two documents of one container. */
function Documents() {
    const hasSheet = useApp(s => !!s.current?.sheet), isNew = useApp(s => !s.current), view = useApp(s => s.view);
    const t = useT();
    if (!hasSheet) return <>{isNew && <StartCard/>}<ReportForm/></>;
    return <>
        <nav className="doc-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={view === 'sheet'} onClick={() => set({view: 'sheet'})}><Icon name="dashboard"/><span>{t('sheetTally')}</span></button>
            <button type="button" role="tab" aria-selected={view === 'report'} onClick={() => set({view: 'report'})}><Icon name="assignment"/><span>{t('tallyReport')}</span></button>
        </nav>
        {view === 'sheet' ? <SheetView/> : <ReportForm/>}
    </>;
}
