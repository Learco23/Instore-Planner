import React, { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Progress } from '../components/ui/progress';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { MapPin, Upload, Download, Loader2, CheckCircle, AlertCircle, Globe, X } from 'lucide-react';
import * as XLSX from 'xlsx';

/**
 * Bulk Geocoder Component
 * Converts addresses to coordinates using Nominatim (OpenStreetMap) API
 * Rate limited: 1 request per second
 */
const BulkGeocoder = ({ onStoresUpdated }) => {
  const [file, setFile] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState([]);
  const [errors, setErrors] = useState([]);
  const [totalRows, setTotalRows] = useState(0);
  const [processedRows, setProcessedRows] = useState(0);
  const fileInputRef = useRef(null);
  const abortRef = useRef(false);

  // Nominatim geocoding function with rate limiting
  const geocodeAddress = async (address) => {
    const encodedAddress = encodeURIComponent(address);
    const url = `https://nominatim.openstreetmap.org/search?q=${encodedAddress}&format=json&limit=1`;
    
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'RM-Instore-Planner/1.0'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data && data.length > 0) {
        return {
          success: true,
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon),
          display_name: data[0].display_name
        };
      } else {
        return { success: false, error: 'Keine Koordinaten gefunden' };
      }
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // Sleep function for rate limiting
  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  const handleFileChange = (event) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setResults([]);
      setErrors([]);
      setProgress(0);
      setProcessedRows(0);
      setTotalRows(0);
    }
  };

  const parseFile = async (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = e.target.result;
          const workbook = XLSX.read(data, { type: 'binary' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet);
          resolve(jsonData);
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = reject;
      reader.readAsBinaryString(file);
    });
  };

  const processFile = async () => {
    if (!file) {
      toast.error('Bitte wählen Sie eine Datei aus');
      return;
    }

    setProcessing(true);
    setProgress(0);
    setResults([]);
    setErrors([]);
    abortRef.current = false;

    try {
      const data = await parseFile(file);
      setTotalRows(data.length);

      const processedResults = [];
      const processingErrors = [];

      for (let i = 0; i < data.length; i++) {
        if (abortRef.current) {
          toast.info('Verarbeitung abgebrochen');
          break;
        }

        const row = data[i];
        
        // Build address from available columns
        // Try common column names
        const addressParts = [];
        
        // Street
        const street = row['street'] || row['Street'] || row['Straße'] || row['strasse'] || row['Adresse'] || row['address'] || '';
        if (street) addressParts.push(street);
        
        // Postal code
        const postalCode = row['postal_code'] || row['PLZ'] || row['plz'] || row['zip'] || row['Postleitzahl'] || '';
        if (postalCode) addressParts.push(postalCode);
        
        // City
        const city = row['city'] || row['City'] || row['Stadt'] || row['Ort'] || '';
        if (city) addressParts.push(city);
        
        // Country
        const country = row['country'] || row['Country'] || row['Land'] || '';
        if (country) addressParts.push(country);

        // Full address column fallback
        const fullAddress = row['full_address'] || row['Adresse'] || row['address'] || addressParts.join(', ');

        if (!fullAddress || fullAddress.trim() === '') {
          processingErrors.push({
            row: i + 2, // +2 for header and 0-index
            ...row,
            error: 'Keine Adressdaten gefunden'
          });
          setProcessedRows(i + 1);
          setProgress(Math.round(((i + 1) / data.length) * 100));
          continue;
        }

        // Geocode with rate limiting (1 request per second)
        const result = await geocodeAddress(fullAddress);
        
        if (result.success) {
          processedResults.push({
            ...row,
            latitude: result.lat,
            longitude: result.lng,
            geocoded_address: result.display_name,
            original_address: fullAddress
          });
        } else {
          processingErrors.push({
            row: i + 2,
            ...row,
            original_address: fullAddress,
            error: result.error
          });
        }

        setProcessedRows(i + 1);
        setProgress(Math.round(((i + 1) / data.length) * 100));
        setResults([...processedResults]);
        setErrors([...processingErrors]);

        // Rate limiting: wait 1 second between requests
        if (i < data.length - 1 && !abortRef.current) {
          await sleep(1100); // 1.1 seconds to be safe
        }
      }

      if (!abortRef.current) {
        toast.success(`Fertig! ${processedResults.length} von ${data.length} Adressen geocodiert`);
      }
    } catch (error) {
      toast.error('Fehler beim Verarbeiten der Datei: ' + error.message);
    } finally {
      setProcessing(false);
    }
  };

  const cancelProcessing = () => {
    abortRef.current = true;
  };

  const downloadResults = () => {
    if (results.length === 0) {
      toast.error('Keine Ergebnisse zum Herunterladen');
      return;
    }

    const workbook = XLSX.utils.book_new();
    
    // Success sheet
    const successSheet = XLSX.utils.json_to_sheet(results);
    XLSX.utils.book_append_sheet(workbook, successSheet, 'Ergebnisse');

    // Errors sheet (if any)
    if (errors.length > 0) {
      const errorSheet = XLSX.utils.json_to_sheet(errors);
      XLSX.utils.book_append_sheet(workbook, errorSheet, 'Fehler');
    }

    // Download
    const fileName = `geocoded_${file.name.replace(/\.[^.]+$/, '')}_${new Date().toISOString().slice(0,10)}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    toast.success('Datei heruntergeladen');
  };

  const clearAll = () => {
    setFile(null);
    setResults([]);
    setErrors([]);
    setProgress(0);
    setProcessedRows(0);
    setTotalRows(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Download template Excel file with example data
  const downloadTemplate = () => {
    const templateData = [
      {
        store_name: 'Beispiel Store 1',
        street: 'Hauptstraße 15',
        postal_code: '80331',
        city: 'München',
        country: 'Germany'
      },
      {
        store_name: 'Beispiel Store 2',
        street: 'Kärntner Straße 25',
        postal_code: '1010',
        city: 'Wien',
        country: 'Austria'
      },
      {
        store_name: 'Beispiel Store 3',
        street: 'Bahnhofstrasse 50',
        postal_code: '8001',
        city: 'Zürich',
        country: 'Switzerland'
      },
      {
        store_name: 'Beispiel Store 4',
        street: 'Gran Via 32',
        postal_code: '28013',
        city: 'Madrid',
        country: 'Spain'
      },
      {
        store_name: 'Beispiel Store 5',
        street: 'Atatürk Bulvarı 100',
        postal_code: '06420',
        city: 'Ankara',
        country: 'Turkey'
      }
    ];

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(templateData);
    
    // Set column widths for better readability
    worksheet['!cols'] = [
      { wch: 20 }, // store_name
      { wch: 25 }, // street
      { wch: 12 }, // postal_code
      { wch: 15 }, // city
      { wch: 15 }  // country
    ];
    
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Adressen');
    XLSX.writeFile(workbook, 'geocoder_vorlage.xlsx');
    toast.success('Vorlage heruntergeladen');
  };

  return (
    <Card className="border-[#E5E7EB] rounded-sm shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-[#0A0A0A] text-lg">
          <Globe className="w-5 h-5 text-[#0055FF]" />
          Bulk Geocoder
        </CardTitle>
        <p className="text-sm text-[#5E6470]">
          Konvertiert Adressen zu Koordinaten (Latitude/Longitude) mittels OpenStreetMap
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Template Download */}
        <div className="p-3 bg-[#F0F9FF] border border-[#0055FF]/20 rounded-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#0A0A0A]">Beispiel-Vorlage</p>
              <p className="text-xs text-[#5E6470]">Excel-Datei mit korrekter Spaltenstruktur und Beispieldaten</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={downloadTemplate}
              className="rounded-sm border-[#0055FF] text-[#0055FF] hover:bg-[#0055FF] hover:text-white"
              data-testid="download-template-btn"
            >
              <Download className="w-4 h-4 mr-2" />
              Vorlage herunterladen
            </Button>
          </div>
        </div>

        {/* File Upload */}
        <div className="space-y-2">
          <Label className="text-sm font-medium">Excel-Datei auswählen</Label>
          <div className="flex gap-2">
            <input
              type="file"
              ref={fileInputRef}
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={processing}
              className="rounded-sm"
            >
              <Upload className="w-4 h-4 mr-2" />
              {file ? file.name : 'Datei wählen'}
            </Button>
            {file && !processing && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearAll}
                className="text-[#5E6470]"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
          <p className="text-xs text-[#5E6470]">
            Unterstützte Spalten: store_name, street, postal_code, city, country
          </p>
        </div>

        {/* Process Button */}
        <div className="flex gap-2">
          {!processing ? (
            <Button
              onClick={processFile}
              disabled={!file}
              className="bg-[#0055FF] hover:bg-[#0044CC] text-white rounded-sm"
            >
              <MapPin className="w-4 h-4 mr-2" />
              Geocodierung starten
            </Button>
          ) : (
            <Button
              onClick={cancelProcessing}
              variant="destructive"
              className="rounded-sm"
            >
              <X className="w-4 h-4 mr-2" />
              Abbrechen
            </Button>
          )}
        </div>

        {/* Progress */}
        {(processing || progress > 0) && (
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-[#5E6470]">
                {processing ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verarbeite... ({processedRows} / {totalRows})
                  </span>
                ) : (
                  'Abgeschlossen'
                )}
              </span>
              <span className="font-medium">{progress}%</span>
            </div>
            <Progress value={progress} className="h-2" />
            <p className="text-xs text-[#5E6470]">
              Hinweis: Nominatim erlaubt max. 1 Anfrage/Sekunde. Große Dateien können mehrere Minuten dauern.
            </p>
          </div>
        )}

        {/* Results Summary */}
        {(results.length > 0 || errors.length > 0) && (
          <div className="flex gap-4 pt-2">
            <div className="flex items-center gap-2 text-sm">
              <CheckCircle className="w-4 h-4 text-[#10B981]" />
              <span className="text-[#10B981] font-medium">{results.length} erfolgreich</span>
            </div>
            {errors.length > 0 && (
              <div className="flex items-center gap-2 text-sm">
                <AlertCircle className="w-4 h-4 text-[#EF4444]" />
                <span className="text-[#EF4444] font-medium">{errors.length} fehlgeschlagen</span>
              </div>
            )}
          </div>
        )}

        {/* Download Button */}
        {results.length > 0 && !processing && (
          <Button
            onClick={downloadResults}
            className="bg-[#10B981] hover:bg-[#059669] text-white rounded-sm"
          >
            <Download className="w-4 h-4 mr-2" />
            Ergebnisse herunterladen (.xlsx)
          </Button>
        )}

        {/* Error Preview */}
        {errors.length > 0 && errors.length <= 5 && (
          <div className="border border-[#EF4444]/20 rounded-sm p-3 bg-[#EF4444]/5">
            <p className="text-sm font-medium text-[#EF4444] mb-2">Fehlerhafte Zeilen:</p>
            <ul className="text-xs text-[#5E6470] space-y-1">
              {errors.slice(0, 5).map((err, i) => (
                <li key={i}>
                  Zeile {err.row}: {err.original_address || 'Keine Adresse'} - {err.error}
                </li>
              ))}
              {errors.length > 5 && (
                <li className="italic">... und {errors.length - 5} weitere</li>
              )}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default BulkGeocoder;
