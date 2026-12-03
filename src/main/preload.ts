import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('offsuit', {
  loadState: (): Promise<Record<string, unknown>> => ipcRenderer.invoke('store:load'),
  /** `{ saved: false, readOnly }` when main refused the write (a newer or externally changed profile). */
  saveState: (obj: Record<string, unknown>): Promise<{ saved: boolean; readOnly: string | null; failed?: string }> =>
    ipcRenderer.invoke('store:save', obj),
  getSeed: (): Promise<number | null> => ipcRenderer.invoke('app:seed'),
  readSettings: (): Promise<unknown> => ipcRenderer.invoke('settings:read'),
  setTheme: (theme: string): Promise<string> => ipcRenderer.invoke('settings:setTheme', theme),
  // The confirmation phrase is re-checked in main; sending it is not authorising it.
  deleteProfile: (confirmation: string): Promise<unknown> =>
    ipcRenderer.invoke('settings:deleteProfile', confirmation),
  // Profile export and import. Main opens the dialogs; nothing here names a path. An import is a pick (a
  // checked preview under an id) then a confirm naming that id; main copies the current profile aside first.
  profileExport: (): Promise<unknown> => ipcRenderer.invoke('profile:export'),
  profileImportPick: (): Promise<unknown> => ipcRenderer.invoke('profile:importPick'),
  profileImportConfirm: (id: string, accept: boolean): Promise<unknown> =>
    ipcRenderer.invoke('profile:importConfirm', id, accept),
});
