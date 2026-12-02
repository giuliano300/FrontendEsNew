import { AppTourService } from '@app/services/app-tour.service';
import { AppStorageService } from '@app/services/app-storage.service';
import { UiTourRestartComponent } from '@app/shared/ui';
import { ChangeDetectorRef, Component, TemplateRef, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule,Validators,FormControl } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { NgxFileDropEntry, FileSystemFileEntry, NgxFileDropModule } from 'ngx-file-drop';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { NgbModule } from '@ng-bootstrap/ng-bootstrap';

// Import Angular Material modules necessari
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatAutocompleteModule } from '@angular/material/autocomplete';

import { Recipients } from '../../classes/Recipients';
import { FncUtils } from '../../fncUtils/fncUtils';
import { checkRecipient, CheckRecipient, hasInvalidEncodingCharacters } from '../../fncUtils/CheckRecipient';
import { FormStorageService } from '../../services/form-storage.service';
import {  bulletinFields, maxUploadLimit, secretKey  } from '@app/config/app-constants';
import { CryptoJS } from '@app/utils/crypto';
import { Bulletins } from '../../classes/Bulletins';
import { EditRecipientComponent } from '../../component/edit-recipient/edit-recipient.component';
import { ProductTypes } from '../../interfaces/EnumTypes';
import { ShepherdService } from 'angular-shepherd';
import { Placement as PopperPlacement } from '@popperjs/core';
import { TourPage } from '../../interfaces/EnumTypes';
import { TourSeen } from '../../interfaces/TourSeen';
import { ComuniItaliani } from '../../interfaces/ComuniItaliani';
import { UtilityService } from '../../services/utility.service';
import { forkJoin } from 'rxjs';


@Component({
  selector: 'app-upload-csv-multiplo',
  imports: [UiTourRestartComponent, CommonModule, ReactiveFormsModule, NgxFileDropModule, RouterLink, NgbModule, MatFormFieldModule, MatInputModule, MatAutocompleteModule],
  templateUrl: './upload-csv-multiplo.component.html',
  styleUrl: './upload-csv-multiplo.component.scss'
})
export class UploadCsvMultiploComponent {
  
  
  private appTour = inject(AppTourService);
private appStorage = inject(AppStorageService);
form: FormGroup;
  formFinale: FormGroup;
  uploadProgress: number | null = null;
  uploadCompleted: boolean = false;
  valid?:boolean | null = null;
  currentModalRef: any;
  alertMessage = false;
  alertText = '';
  templateRefClose: any;

  fileName: string = '';
  base64File: string = '';
  errorMessage: string = '';
  bulletin: boolean = false;
  csvData: any[] = [];
  recipients: Recipients[] = [];
  bulletins?: Bulletins[] = [];
  checkRecipient: checkRecipient[] = [];
  checkRecipientAll: checkRecipient[] = [];
  nominativiCaricati: number = 0;
  nominativiValidi: number = 0;
  nominativiInErrore: number = 0;
  bulletinText: string | null = "senza bollettino";
  result: { recipient: Recipients, bulletin?: Bulletins }[] = [];
  recipientBulletin: { recipient: Recipients, isValid:boolean,  bulletin?: Bulletins } = {
    recipient: new Recipients,
    bulletin: undefined,
    isValid: false
  };

  notUploaded:boolean = true;
  checking:boolean = false;

  backLink: string = "";
  ffwLink: string = "";

  comuniItaliani: ComuniItaliani[] = [];

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router,
    private formStorage: FormStorageService,
    private modalService: NgbModal,
    private shepherdService: ShepherdService,
    private utilityService: UtilityService
  ) {
    this.form = this.fb.group({
      // eventuali altri controlli
    });
    this.formFinale = this.fb.group({
      // eventuali altri controlli
    });
  }


  page: number = TourPage.uploadCsvMulti;

  ngOnInit(): void {
    
    Promise.all([
        this.formStorage.getForm('step2'),
      ]).then(([step1]) => {
        if(!step1)
          this.router.navigate(['/']);
  
          const datiDecriptati = JSON.parse(CryptoJS.AES.decrypt(step1, secretKey).toString(CryptoJS.enc.Utf8));
          if(datiDecriptati.bollettino == 1){
            this.bulletin = true;
            this.bulletinText = "con bollettino";
          }

          switch(parseInt(datiDecriptati.prodotto)){
            case ProductTypes.ROL:
            case ProductTypes.MOL:
              this.backLink = "/invioMultiploRaccomandata2";
              this.ffwLink = "/invioMultiploRaccomandata4";
              break;
            case ProductTypes.LOL:
            case ProductTypes.COL1:
            case ProductTypes.COL4:
              this.backLink = "/invioMultiploLettera2";
              this.ffwLink = "/invioMultiploLettera4";
              break;
            case ProductTypes.AGOL:
              this.backLink = "/invioMultiploAgol2";
              this.ffwLink = "/invioMultiploAgol4";
              break;
          }


      });

      this.http
      .get<ComuniItaliani[]>('assets/json/gi_comuni_cap.json')
      .subscribe(data => {
        this.comuniItaliani = data;
      });

      this.getTourInThisPage();

  }

  parseCsv(csvText: string): { recipient: Recipients, bulletin?: Bulletins }[] {
    const lines = csvText.trim().split('\n');
    const headers = lines[0].split(';').map(h => h.trim().toLowerCase());

    const hasBulletin = bulletinFields.some(f => headers.includes(f));

    for (let i = 1; i < lines.length; i++) {
      const rowValues = lines[i].split(';').map(v => v.trim());
      if (rowValues.length !== headers.length) continue;

      const row: any = {};
      for (let j = 0; j < headers.length; j++) {
        row[headers[j]] = rowValues[j] || null;
      }

      const recipient = FncUtils.mapCsvToRecipient(row);
      const invalidEncodingIndex = rowValues.findIndex(value => hasInvalidEncodingCharacters(value));
      if (invalidEncodingIndex >= 0) {
        recipient.encodingError = `Il campo ${headers[invalidEncodingIndex]} contiene caratteri non ammessi (�, Ã o Â) - destinatario`;
      }
      const bulletin = hasBulletin ? FncUtils.mapCsvToBulletin(row, recipient.tempGuid, this.comuniItaliani, this.utilityService) : undefined;

      this.result.push({ recipient, bulletin });
    }

    //console.log(this.result);

    return this.result;
  }

    onFileDrop(files: NgxFileDropEntry[]) {
      this.errorMessage = '';
      this.fileName = '';
      this.base64File = '';
      this.uploadProgress = 0;
      this.uploadCompleted = false;
      this.valid = null;

      if (files.length !== 1) {
        this.errorMessage = 'Puoi caricare solo un file alla volta.';
        return;
      }

      const droppedFile = files[0];

      if (droppedFile.fileEntry.isFile) {
        const fileEntry = droppedFile.fileEntry as FileSystemFileEntry;

        fileEntry.file((file: File) => {
          if (file.type !== 'text/csv' && !file.name.toLowerCase().endsWith('.csv')) {
            this.errorMessage = 'Il file deve essere in formato CSV.';
            return;
          }


          this.fileName = file.name;
          const reader = new FileReader();

          reader.onprogress = (event) => {
            if (event.lengthComputable) {
              this.uploadProgress = Math.round((event.loaded / event.total) * 100);
            }
          };

          reader.onload = () => {
            this.checking = true;
            this.recipients = [];
            this.bulletins = [];
            this.checkRecipient = [];
            this.checkRecipientAll = [];
            this.result = []; 
            this.nominativiCaricati = 0;
            this.nominativiValidi = 0;
            this.nominativiInErrore = 0;         
            const text = FncUtils.decodeCsvFile(reader.result as ArrayBuffer);

            const parsedRows = this.parseCsv(text);
            
            // Estrai solo i recipients
            this.recipients = parsedRows.map(r => r.recipient);
            
            // Salva anche i bulletins, se presenti
            this.bulletins = parsedRows
                .filter(r => r.bulletin !== undefined)
                .map(r => r.bulletin!);

            //console.log(this.bulletins);

            // Conta le righe (ignorando eventualmente una riga vuota finale)
            const lines = text.split(/\r\n|\n/).filter(line => line.trim() !== '');

            if (lines.length > maxUploadLimit) {
              this.errorMessage = 'Il file non può contenere più di ' + maxUploadLimit + ' righe.';
              this.uploadProgress = 0;
              this.checking = false;
              return;
            }

            this.checkRecipient = [];
            forkJoin({
              comuni: FncUtils.getComuniList(this.http),
              exclusions: FncUtils.getGenericPostalCodeExclusions(this.http)
            }).subscribe({
              next: data => {
              for(var i = 0; i < this.recipients.length; i++){
                  const result = CheckRecipient(this.recipients[i], data.comuni, false, data.exclusions);
                  this.checkRecipient.push(result);
                };

                this.nominativiCaricati = this.checkRecipient.length;
                this.nominativiValidi = this.checkRecipient.filter(r => r.valido).length;
                this.nominativiInErrore = this.checkRecipient.filter(r => !r.valido).length;        
                this.checking = false;    
                this.notUploaded = false;
                this.checkRecipientAll = this.checkRecipient;
              },
              error: err => {
                console.error(err);
                this.errorMessage = 'Impossibile caricare l’elenco aggiornato dei CAP generici esclusi.';
                this.checking = false;
              }
            });
          };
          reader.readAsArrayBuffer(file);

          reader.onerror = () => {
            this.errorMessage = 'Errore durante la lettura del file.';
            this.uploadProgress = 0;
          };
        });

      } 
      else 
      {
        this.errorMessage = 'Non è stato caricato un file valido.';
      }
    }
    
    onSubmit() {
      if (this.formFinale.valid) {

        let destinatari = this.checkRecipientAll.filter(r => r.valido).map(r => r.recipient);

        const destinatariEnc = CryptoJS.AES.encrypt(JSON.stringify(destinatari), secretKey).toString();

        this.formStorage.saveForm('destinatari', destinatariEnc);

        if(this.bulletin)
        {
          const validGuids = new Set(destinatari.map(r => r!.tempGuid));

          const bollettini = this.bulletins!.filter(b => b.tempRecipientGuid && validGuids.has(b.tempRecipientGuid));     
        
          const bollettiniEnc = CryptoJS.AES.encrypt(JSON.stringify(bollettini), secretKey).toString();

          this.formStorage.saveForm('bollettini', bollettiniEnc);

        }
        
        this.router.navigate([this.ffwLink]);
      }
    }


    // Metodo per aprire il modal e salvare il riferimento
    openModalWithData(r: checkRecipient): void {
      // Riempie il form con i dati di r

      this.recipientBulletin.recipient = r.recipient!;

      if(this.bulletin){
        const bulletin = this.bulletins?.find(a => a.tempRecipientGuid == r.recipient?.tempGuid);
        this.recipientBulletin.bulletin = bulletin;
      }

      this.recipientBulletin.isValid = r.valido;
      const modalRef = this.modalService.open(EditRecipientComponent);
      modalRef.componentInstance.formData = this.recipientBulletin;
      modalRef.componentInstance.haveBulletin = this.bulletin;
      const isValidBefore = r.valido;

    // Ascolta l'evento dataSaved
      modalRef.componentInstance.dataSaved.subscribe((updatedData: any) => {
        this.recipientBulletin = updatedData;
        modalRef.componentInstance.validChange.subscribe((v: any) => {
          if(v.valid && v.isChange){

            const obj = this.checkRecipient.find(
              r => r.recipient?.tempGuid === this.recipientBulletin.recipient.tempGuid
            );

            obj!.recipient = this.recipientBulletin.recipient;
            if(this.recipientBulletin.bulletin){
              let b = this.bulletins!.find(
                r => r.tempRecipientGuid === this.recipientBulletin.recipient.tempGuid
              );

              if (b) {
                Object.assign(b, this.recipientBulletin.bulletin);
              }            
            }

            obj!.valido = true;
            obj!.errore = "";
            if(!isValidBefore)
            {
              this.nominativiValidi += 1;
              this.nominativiInErrore -= 1;
            }
            this.getFilterRecipients();

         }

        });
        
        modalRef.close(); // chiudi il modale manualmente
      });

      // Ascolta la chiusura (se usi @Output() close)
      modalRef.componentInstance.close?.subscribe(() => {
        modalRef.dismiss();
      });

    }

    getCheckRecipients(valid?:boolean | null){
      this.valid = valid;
      this.getFilterRecipients();
    };

    getFilterRecipients(){
      if(this.valid === null)
        this.checkRecipient = this.checkRecipientAll; 
      if(this.valid !)
        this.checkRecipient = this.checkRecipientAll.filter(r => r.valido);
      if(this.valid  === false)
        this.checkRecipient = this.checkRecipientAll.filter(r => !r.valido);        

    }

    get hasValidRecipients(): boolean {
      return this.checkRecipientAll?.some(r => r.valido) ?? false;
    }

    get hasInvalidRecipients(): boolean {
      return this.checkRecipientAll?.some(r => !r.valido) ?? false;
    }

    downloadErrorCsv(): void {
      const rows = this.checkRecipientAll.filter(r => !r.valido);
      if (!rows.length) return;

      const headers = ['Nominativo', 'Indirizzo completo', 'Nomefile', 'Errore'];
      const csvRows = [
        headers,
        ...rows.map(r => {
          const recipient = r.recipient;
          return [
            recipient?.businessName ?? '',
            this.getCompleteAddress(recipient),
            recipient?.fileName ?? this.fileName,
            r.errore ?? ''
          ];
        })
      ];

      const csvContent = csvRows
        .map(row => row.map(value => this.escapeCsvValue(value)).join(';'))
        .join('\r\n');
      const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'errori-nominativi.csv';
      link.click();
      URL.revokeObjectURL(url);
    }

    private getCompleteAddress(recipient?: Recipients | null): string {
      if (!recipient) return '';

      return [
        recipient.address,
        recipient.complementAddress,
        recipient.zipCode,
        recipient.city,
        recipient.province
      ]
        .filter(value => !!value)
        .join(' ');
    }

    private escapeCsvValue(value: string): string {
      const normalizedValue = value.replace(/\r?\n|\r/g, ' ');
      if (/[;"\r\n]/.test(normalizedValue)) {
        return `"${normalizedValue.replace(/"/g, '""')}"`;
      }

      return normalizedValue;
    }


    startTour() {
      const steps = [
        {
          id: 'uploadmulti',
          text: 'Carcia una lista di destinatari in formato .CSV <br><em>(sotto puoi scaricare il file di esempio)</em>',
          attachTo: {
            element: '.step-1',
            on: 'bottom' as PopperPlacement
          },
          modalOverlayOpeningPadding: 14,
          modalOverlayOpeningRadius: 5,
          classes: 'margin-step-y', 
          buttons: [
            { text: 'X Chiudi tour', action: () => this.shepherdService.complete(), classes:"close" },
            { text: 'Avanti', action: () => this.shepherdService.next() }
          ]
        },
        {
          id: 'uploadmulti2',
          text: 'In questa sezione verrà visualizzato il risultato del caricamento con eventuali errori.',
          attachTo: {
            element: '.step-2',
            on: 'bottom' as PopperPlacement
          },
          modalOverlayOpeningPadding: 14,
          modalOverlayOpeningRadius: 5,
          classes: 'margin-step-y', 
          buttons: [
            { text: 'X Chiudi tour', action: () => this.shepherdService.complete(), classes:"close" },
            { text: 'Avanti', action: () => this.shepherdService.next() }
          ]
        },
        {
          id: 'uploadmultiend',
          text: "Clicca su <strong>'AVANTI'</strong> per continuare, oppure su <strong>'INDIETRO'</strong> per tornare allo step precedente.",
          attachTo: {
            element: '.step-end',
            on: 'bottom' as PopperPlacement
          },
          modalOverlayOpeningPadding: 14,
          modalOverlayOpeningRadius: 5,
          classes: 'margin-step-y', 
          buttons: [
            { text: 'Fine', action: () => this.shepherdService.complete() }
          ]
        }

      ];
    this.appTour.start(this.page, steps);

  }

  
  //COPIARE SENZA TOCCARE
  restartTour(){
    this.startTour();
  }

  getTourInThisPage(){
    let userTourPage: TourSeen[] = JSON.parse(this.appStorage.getItem("userTourPage")?.toString() || "[]");
    if(!userTourPage.some(tour => tour.page === this.page))
      this.startTour();
  }

  ///////////////////////////

}
