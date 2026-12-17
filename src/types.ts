export type Direction = 'IMPORT' | 'EXPORT';

export interface User { id?: number; username: string; fullName: string; role: 'ADMIN' | 'CLERK'; enabled?: boolean }
export interface PackageType { id?: number; code: string; name?: string | null; nameEn?: string | null; nameRu?: string | null; icon?: string | null; sortOrder?: number | null; active?: boolean }
export interface ItemRecognition { seen: string; matches: {lineNo: number; confidence: 'HIGH' | 'MEDIUM' | 'LOW'; reason: string}[] }
export interface Settings { packageTypes: PackageType[]; minColumns: number; maxColumns: number; mailEnabled?: boolean; sheetReading?: boolean; officeEmail?: string }
export interface JobRole { id: number; name: string; icon?: string | null; reportField?: string | null; sortOrder?: number | null; active: boolean; employees: number }
export interface Employee { id: number; fullName: string; phone?: string | null; active: boolean; roleIds: number[] }
export interface CommonDamage { id: number; text: string; textEn?: string | null; textRu?: string | null; sortOrder?: number | null; active: boolean }
export interface Directory { roles: JobRole[]; employees: Employee[]; damages: CommonDamage[] }
export interface MailContact { id: number; name: string; email: string; note?: string | null; defaultSelected: boolean; active: boolean }

export interface SheetItem {
    lineNo: number; itemRef?: string | null; forwarder?: string | null; marks?: string | null; declared: number; actual: number;
    packageCode?: string | null; weightKg?: number | null; volumeM3?: number | null; goods?: string | null; consignee?: string | null;
    cages?: number | null; pallets?: number | null; location?: string | null; locationNotes?: string | null;
}
export interface Sheet {
    id: number; containerNumber: string; containerLength?: string | null; manifest?: string | null; internalFile?: string | null;
    agentDeal?: string | null; vesselName?: string | null; voyage?: string | null; loadingPort?: string | null; shipAgent?: string | null;
    mainForwarder?: string | null; declaredSeal?: string | null; barcode?: string | null; printedAt?: string | null; items: SheetItem[];
}
export interface SheetDocument { id: number; fileName: string; contentType: string }

export interface LineData { lineNo: number; packageType: string | null; marks: string | null; counts: (number | null)[]; pallets: number | null; note?: string | null; approved?: boolean; approvedBy?: string | null; approvedAt?: string | null; issue?: boolean; labelsPrinted?: number | null; partial?: boolean }
export interface RemarkData { lineNo: number; damageRemark: string | null; quantityRemark: string | null }
/** What the form sends; the server's answer has the same fields and more. */
export interface ReportBody { direction: Direction; lines: LineData[]; remarks: RemarkData[]; [field: string]: unknown }
export interface Report {
    id: number; status: 'DRAFT' | 'CLOSED'; containerNumber: string; sheet: Sheet | null;
    direction?: Direction; vesselName?: string | null; customer?: string | null; unloadingDate?: string | null;
    totalPackages?: number; totalPallets?: number; createdBy?: string; lines?: LineData[]; remarks?: RemarkData[];
}
export interface ReportSummary {
    id: number; direction: Direction; status: 'DRAFT' | 'CLOSED'; containerNumber: string; vesselName?: string | null;
    customer?: string | null; unloadingDate?: string | null;
    sheet: {items: number; completedItems: number; declared: number; actual: number} | null;
}
export interface Photo { id: number; lineNo?: number | null; caption?: string | null }

/** A report kept on this device. auto = saved because there was no network, sent by itself later. */
export interface OutboxItem { localId: string; serverId: number | null; savedAt: string; auto: boolean; error: string | null; body: ReportBody; sheet: Sheet | null }
/** Read from the paper by the server; anything unreadable is null. */
export interface SheetDraft { items: Partial<SheetItem>[]; [field: string]: unknown }
