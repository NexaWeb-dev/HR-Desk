import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { SheetPreview } from '../components/reports/SheetPreview.jsx';

/**
 * Build an Excel report, show it in the spreadsheet preview, and download
 * it from there (or directly). The Excel library is only loaded on demand.
 *
 *   const xl = useExcelPreview();
 *   xl.preview((lib) => ({ title, sheets, filename, final }))
 *   xl.download((lib) => ({ ... }))
 *   return <>{...}{xl.element}</>
 */
export function useExcelPreview() {
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState('');

  const build = useCallback(async (builder) => {
    const lib = await import('../utils/excelExport.js');
    return { ...builder(lib), lib };
  }, []);

  const preview = useCallback(async (builder, key = 'preview') => {
    setBusy(key);
    try { setReport(await build(builder)); }
    catch (e) { toast.error('Could not build the report', { description: e.message }); }
    finally { setBusy(''); }
  }, [build]);

  const save = (r) => {
    r.lib.downloadWorkbook(r.sheets, r.filename);
    toast.success('Excel file downloaded', { description: r.filename });
  };

  const download = useCallback(async (builder, key = 'download') => {
    setBusy(key);
    try { save(await build(builder)); }
    catch (e) { toast.error('Could not create the Excel file', { description: e.message }); }
    finally { setBusy(''); }
  }, [build]);

  const element = (
    <SheetPreview
      open={Boolean(report)}
      onClose={() => setReport(null)}
      title={report?.title}
      sheets={report?.sheets}
      filename={report?.filename}
      final={report?.final}
      onDownload={() => { try { save(report); } catch (e) { toast.error('Could not create the Excel file', { description: e.message }); } }}
    />
  );

  return { preview, download, busy, element };
}
