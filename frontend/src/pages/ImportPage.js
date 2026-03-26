import React, { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { importStores, importMultipliers } from '../services/api';
import { toast } from 'sonner';
import { Upload, FileSpreadsheet, MapPin, Activity, CheckCircle, AlertCircle, FileJson } from 'lucide-react';

const ImportPage = () => {
  const [storeFile, setStoreFile] = useState(null);
  const [multiplierFile, setMultiplierFile] = useState(null);
  const [storeLoading, setStoreLoading] = useState(false);
  const [multiplierLoading, setMultiplierLoading] = useState(false);
  const [storeResult, setStoreResult] = useState(null);
  const [multiplierResult, setMultiplierResult] = useState(null);
  
  const storeInputRef = useRef(null);
  const multiplierInputRef = useRef(null);

  const handleStoreImport = async () => {
    if (!storeFile) {
      toast.error('Please select a file');
      return;
    }
    setStoreLoading(true);
    setStoreResult(null);
    try {
      const response = await importStores(storeFile);
      setStoreResult({ success: true, ...response.data });
      toast.success(`Imported ${response.data.created} stores`);
    } catch (error) {
      setStoreResult({ success: false, error: error.response?.data?.detail || 'Import failed' });
      toast.error('Store import failed');
    } finally {
      setStoreLoading(false);
    }
  };

  const handleMultiplierImport = async () => {
    if (!multiplierFile) {
      toast.error('Please select a file');
      return;
    }
    setMultiplierLoading(true);
    setMultiplierResult(null);
    try {
      const response = await importMultipliers(multiplierFile);
      setMultiplierResult({ success: true, ...response.data });
      toast.success(`Imported ${response.data.created} multipliers`);
    } catch (error) {
      setMultiplierResult({ success: false, error: error.response?.data?.detail || 'Import failed' });
      toast.error('Multiplier import failed');
    } finally {
      setMultiplierLoading(false);
    }
  };

  const FileDropZone = ({ 
    file, 
    setFile, 
    inputRef, 
    accept, 
    title, 
    description, 
    icon: Icon,
    formats 
  }) => (
    <div
      className={`border-2 border-dashed rounded-sm p-8 text-center cursor-pointer transition-colors ${
        file ? 'border-[#10B981] bg-[#10B981]/5' : 'border-[#E5E7EB] hover:border-[#DF0000] hover:bg-[#F9FAFB]'
      }`}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const droppedFile = e.dataTransfer.files[0];
        if (droppedFile) setFile(droppedFile);
      }}
    >
      <input
        type="file"
        ref={inputRef}
        className="hidden"
        accept={accept}
        onChange={(e) => setFile(e.target.files?.[0] || null)}
        data-testid={`${title.toLowerCase().replace(' ', '-')}-input`}
      />
      <div className={`w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center ${
        file ? 'bg-[#10B981]/10' : 'bg-[#F9FAFB]'
      }`}>
        {file ? (
          <CheckCircle className="w-8 h-8 text-[#10B981]" />
        ) : (
          <Icon className="w-8 h-8 text-[#5E6470]" />
        )}
      </div>
      <h3 className="text-lg font-semibold text-[#0A0A0A] mb-1" style={{ fontFamily: 'Manrope' }}>
        {file ? file.name : title}
      </h3>
      <p className="text-sm text-[#5E6470] mb-4">
        {file ? `${(file.size / 1024).toFixed(1)} KB` : description}
      </p>
      {!file && (
        <div className="flex items-center justify-center gap-2 text-xs text-[#5E6470]">
          <span>Supported formats:</span>
          {formats.map((fmt, i) => (
            <span key={fmt} className="px-2 py-1 bg-[#F9FAFB] rounded">
              {fmt}
            </span>
          ))}
        </div>
      )}
      {file && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setFile(null);
          }}
          className="text-sm text-[#DF0000] hover:underline"
        >
          Remove file
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-6" data-testid="import-page">
      {/* Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          Data Import
        </h1>
        <p className="text-sm text-[#5E6470] mt-1">Import store locations and multiplier data</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Store Import */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
              <MapPin className="w-5 h-5 text-[#DF0000]" />
              Import Stores
            </CardTitle>
            <p className="text-sm text-[#5E6470]">Upload store list with geo coordinates</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <FileDropZone
              file={storeFile}
              setFile={setStoreFile}
              inputRef={storeInputRef}
              accept=".json,.csv,.xlsx,.xls"
              title="Drop Store File"
              description="Drag and drop or click to select"
              icon={FileJson}
              formats={['JSON', 'CSV', 'Excel']}
            />

            <div className="bg-[#F9FAFB] p-4 rounded-sm">
              <h4 className="text-sm font-semibold mb-2">Expected Format (JSON)</h4>
              <pre className="text-xs text-[#5E6470] overflow-x-auto">
{`{
  "players": [
    {
      "id": "store_123",
      "name": "Store Name",
      "location": {
        "city": "Berlin",
        "zip": "10115",
        "lat": 52.5200,
        "lon": 13.4050,
        "country_code": "DE"
      }
    }
  ]
}`}
              </pre>
            </div>

            <Button
              onClick={handleStoreImport}
              disabled={!storeFile || storeLoading}
              className="w-full bg-[#DF0000] hover:bg-[#B30000] rounded-sm h-10"
              data-testid="import-stores-btn"
            >
              {storeLoading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                  Importing...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Import Stores
                </>
              )}
            </Button>

            {storeResult && (
              <div className={`p-4 rounded-sm ${
                storeResult.success ? 'bg-[#10B981]/10 border border-[#10B981]/20' : 'bg-[#EF4444]/10 border border-[#EF4444]/20'
              }`}>
                {storeResult.success ? (
                  <div className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-[#10B981] flex-shrink-0" />
                    <div>
                      <p className="font-medium text-[#10B981]">Import Successful</p>
                      <p className="text-sm text-[#5E6470]">
                        Created {storeResult.created} stores from {storeResult.total_processed} records
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-[#EF4444] flex-shrink-0" />
                    <div>
                      <p className="font-medium text-[#EF4444]">Import Failed</p>
                      <p className="text-sm text-[#5E6470]">{storeResult.error}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Multiplier Import */}
        <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-semibold flex items-center gap-2" style={{ fontFamily: 'Manrope' }}>
              <Activity className="w-5 h-5 text-[#0055FF]" />
              Import Multipliers
            </CardTitle>
            <p className="text-sm text-[#5E6470]">Upload audience multiplier data by store/time</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <FileDropZone
              file={multiplierFile}
              setFile={setMultiplierFile}
              inputRef={multiplierInputRef}
              accept=".csv,.xlsx,.xls"
              title="Drop Multiplier File"
              description="Drag and drop or click to select"
              icon={FileSpreadsheet}
              formats={['CSV', 'Excel']}
            />

            <div className="bg-[#F9FAFB] p-4 rounded-sm">
              <h4 className="text-sm font-semibold mb-2">Expected Format (CSV/Excel)</h4>
              <div className="overflow-x-auto">
                <table className="text-xs w-full">
                  <thead>
                    <tr className="border-b border-[#E5E7EB]">
                      <th className="text-left py-1 px-2 text-[#5E6470]">store_id</th>
                      <th className="text-left py-1 px-2 text-[#5E6470]">datetime</th>
                      <th className="text-left py-1 px-2 text-[#5E6470]">multiplier_value</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-1 px-2">store_123</td>
                      <td className="py-1 px-2">2025-01-15 10:00</td>
                      <td className="py-1 px-2">1.5</td>
                    </tr>
                    <tr>
                      <td className="py-1 px-2">store_123</td>
                      <td className="py-1 px-2">2025-01-15 11:00</td>
                      <td className="py-1 px-2">1.8</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <Button
              onClick={handleMultiplierImport}
              disabled={!multiplierFile || multiplierLoading}
              className="w-full bg-[#0055FF] hover:bg-[#0044CC] rounded-sm h-10"
              data-testid="import-multipliers-btn"
            >
              {multiplierLoading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                  Importing...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Import Multipliers
                </>
              )}
            </Button>

            {multiplierResult && (
              <div className={`p-4 rounded-sm ${
                multiplierResult.success ? 'bg-[#10B981]/10 border border-[#10B981]/20' : 'bg-[#EF4444]/10 border border-[#EF4444]/20'
              }`}>
                {multiplierResult.success ? (
                  <div className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-[#10B981] flex-shrink-0" />
                    <div>
                      <p className="font-medium text-[#10B981]">Import Successful</p>
                      <p className="text-sm text-[#5E6470]">
                        Created {multiplierResult.created} multiplier records
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-[#EF4444] flex-shrink-0" />
                    <div>
                      <p className="font-medium text-[#EF4444]">Import Failed</p>
                      <p className="text-sm text-[#5E6470]">{multiplierResult.error}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Info Section */}
      <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
        <CardContent className="p-6">
          <h3 className="text-lg font-semibold mb-4" style={{ fontFamily: 'Manrope' }}>Import Guidelines</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <h4 className="font-medium mb-2 text-[#0A0A0A]">Store Import</h4>
              <ul className="space-y-1 text-[#5E6470]">
                <li>• JSON format should match the inventory export structure</li>
                <li>• Each store requires name, city, zip, and coordinates (lat/lng)</li>
                <li>• Country codes are auto-mapped (DE, AT, CH, ES, TR)</li>
                <li>• Duplicate stores (by external_id) are skipped</li>
                <li>• AMC data is imported as multipliers automatically</li>
              </ul>
            </div>
            <div>
              <h4 className="font-medium mb-2 text-[#0A0A0A]">Multiplier Import</h4>
              <ul className="space-y-1 text-[#5E6470]">
                <li>• CSV or Excel format required</li>
                <li>• Columns: store_id, datetime, multiplier_value</li>
                <li>• Store ID must match existing stores</li>
                <li>• Multipliers affect impression calculations</li>
                <li>• Higher multipliers = more impressions per playout</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default ImportPage;
