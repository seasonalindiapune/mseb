const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bodyParser = require('body-parser');
const multer = require('multer');
const fs = require("fs");
const crypto = require("crypto");
const XLSX = require("xlsx");
const PDFDocument = require("pdfkit");

const app = express();
const PORT = 3000;

const db = new sqlite3.Database('./data/database.db');
const pendingEmiImports = new Map();
const pendingEmployeeImports = new Map();
const bulkImportUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));

// Ensure docs folder exists
const docsDir = path.join(__dirname, "docs");
if (!fs.existsSync(docsDir)) {
  fs.mkdirSync(docsDir, { recursive: true });
}

// Multer storage setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, docsDir);
  },
  filename: (req, file, cb) => {
    const { cpf, name } = req.body;
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    let docType = "file";

    if (file.fieldname === "aadhaar_copy") docType = "Aadhaar";
    if (file.fieldname === "pan_copy") docType = "PAN";
    if (file.fieldname === "employee_photo") docType = "Photo";

    const safeName = name.replace(/\s+/g, "_"); // replace spaces
    const ext = path.extname(file.originalname);
    const newFileName = `${cpf}_${dateStr}_${safeName}_${docType}${ext}`;

    cb(null, newFileName);
  },
});

const upload = multer({ storage });

// Multer storage for loan documents
const storageLoanDocs = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, "docs/loans/");  // keep your project/docs/loans path
    },
    filename: function (req, file, cb) {
        const cpf = req.body.cpf_number || 'unknown';
        const name = (req.body.employee_name || 'Employee').replace(/\s+/g, '');
        const dateStr = new Date().toISOString().slice(0,10).replace(/-/g,''); // YYYYMMDD
        const ext = path.extname(file.originalname);

        // Map field names to nicer suffixes
        const suffixMap = {
            cheque_photo: 'Cheque',
            stamp_paper: 'StampPaper',
            society_form: 'SocietyForm',
            aadhar_copy: 'Aadhaar',
            pan_copy: 'PAN',
            salary_slip: 'SalarySlip',
            post_dated_cheques: 'PostDatedCheques',
            no_dues_certificate: 'NoDuesCert'
        };

        const suffix = suffixMap[file.fieldname] || file.fieldname;

        cb(null, `${cpf}_${dateStr}_${name}_${suffix}${ext}`);
    }
});

const uploadLoanDocs = multer({ storage: storageLoanDocs });





// ---------------------------------------------------------------------------------------------
// Routes
app.get('/', (req, res) => {
    res.redirect('/employees');
});

// Employee List
app.get('/employees', (req, res) => {
    const list_qry = `
        SELECT e.name, e.cpf_number, e.society_code,
               COALESCE(l.EMI_amount, 0) + e.share_amount AS current_month_ded,
               l.loan_amount AS loan_amount,
               e.share_amount AS share_amount,
               l.loan_amount AS total_loans,
               EMI_amount, remaining_principal, roi
        FROM employee AS e
        LEFT OUTER JOIN loan AS l
        ON e.cpf_number = l.cpf_number
        ORDER BY e.cpf_number
    `;
    db.all(list_qry, [], (err, employees) => {
        if (err) throw err;
        res.render('employees', { employees });
    });
});

// Loans
app.get('/loans', (req, res) => {
    db.all(`SELECT loan_id, cpf_number, loan_amount, roi, loan_type, tenure,
                   strftime('%d-%m-%Y', application_date) as application_date,
                   strftime('%d-%m-%Y', disburstment_date) as disburstment_date,
                   strftime('%d-%m-%Y', end_date) as end_date,
                   strftime('%d-%m-%Y', clossing_date) as clossing_date,
                   EMI_amount, total_emis, remaining_emis, remaining_loan,
                   remaining_principal, interest_paid, cheque_number,
                   cheque_photo, status
            FROM loan`, [], (err, loans) => {
        if (err) throw err;
        res.render('loans', { loans });
    });
});

// ==================== LOAN ADD ====================
// Render form to add a new loan
app.get('/loan_add/:cpf_number', (req, res) => {
    const cpf_number = req.params.cpf_number;
    const sql = `SELECT name FROM Employee WHERE cpf_number = ?`;
    let name = '';
    db.get(sql, [cpf_number], (err, row) => {
        if (err) {
            return console.error(err.message);
        }
        name = row.name;    
    })
    console.log(req.query);
    console.log(cpf_number);
        db.all("select loan_id, cpf_number,loan_amount,roi,loan_type,tenure,strftime('%d-%m-%Y', application_date) as application_date,strftime('%d-%m-%Y', disburstment_date) as disburstment_date,strftime('%d-%m-%Y', end_date) as end_date,strftime('%d-%m-%Y', clossing_date) as clossing_date,EMI_amount,total_emis,remaining_emis,remaining_loan,remaining_principal,interest_paid,cheque_number,cheque_photo,status from loan where cpf_number = ?", [cpf_number], (err, loans) => {
            if (err) {
                return console.error(err.message);
            }
            res.render('loan_add', { cpf_number, name, loans });
        });
});

// ==================== LOAN SAVE ====================
app.post('/loan_save', uploadLoanDocs.fields([
    { name: 'cheque_photo', maxCount: 1 },
    { name: 'stamp_paper', maxCount: 1 },
    { name: 'society_form', maxCount: 1 },
    { name: 'aadhar_copy', maxCount: 1 },
    { name: 'pan_copy', maxCount: 1 },
    { name: 'salary_slip', maxCount: 1 },
    { name: 'post_dated_cheques', maxCount: 1 },
    { name: 'no_dues_certificate', maxCount: 1 }
]), (req, res) => {
    const {
        cpf_number, loan_amount, roi, loan_type, tenure, EMI_amount,
        application_date, disburstment_date, end_date, clossing_date,
        cheque_number, status
    } = req.body;

    // Handle file uploads
    const fileFields = [
        'cheque_photo', 'stamp_paper', 'society_form',
        'aadhar_copy', 'pan_copy', 'salary_slip',
        'post_dated_cheques', 'no_dues_certificate'
    ];

    const uploadedFiles = {};

    fileFields.forEach(field => {
        if (req.files[field] && req.files[field].length > 0) {
            uploadedFiles[field] = req.files[field][0].filename;
        }
    });

    const sql = `INSERT INTO loan (cpf_number, loan_amount, roi, loan_type, tenure,
                                    EMI_amount, application_date, disburstment_date,
                                    end_date, clossing_date, cheque_number, status,
                                    cheque_photo, stamp_paper, society_form,
                                    aadhar_copy, pan_copy, salary_slip,
                                    post_dated_cheques, no_dues_certificate)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                         ?, ?, ?, ?, ?, ?, ?, ?)`;

    const params = [
        cpf_number, loan_amount, roi, loan_type, tenure, EMI_amount,
        application_date, disburstment_date, end_date, clossing_date,
        cheque_number, status,
        uploadedFiles.cheque_photo, uploadedFiles.stamp_paper, uploadedFiles.society_form,
        uploadedFiles.aadhar_copy, uploadedFiles.pan_copy, uploadedFiles.salary_slip,
        uploadedFiles.post_dated_cheques, uploadedFiles.no_dues_certificate
    ];

    db.run(sql, params, function (err) {
        if (err) {
            console.error(err.message);
            res.status(500).send("Error saving loan data");
            return;
        }

        // Loan saved successfully
        res.redirect('/loans');
    });
});

// ==================== EMPLOYEE ADD ====================
// Render form to add a new employee
app.get('/employee_add', (req, res) => {
    res.render('employee_add');
});

// ==================== EMPLOYEE SAVE ====================
app.post('/employee_save', upload.fields([
    { name: 'aadhaar_copy', maxCount: 1 },
    { name: 'pan_copy', maxCount: 1 },
    { name: 'employee_photo', maxCount: 1 }
]), (req, res) => {
    const { cpf, name, society_code, share_amount } = req.body;

    // Handle file uploads
    const fileFields = ['aadhaar_copy', 'pan_copy', 'employee_photo'];
    const uploadedFiles = {};

    fileFields.forEach(field => {
        if (req.files[field] && req.files[field].length > 0) {
            uploadedFiles[field] = req.files[field][0].filename;
        }
    });

    const sql = `INSERT INTO employee (cpf_number, name, society_code, share_amount,
                                        aadhaar_copy, pan_copy, employee_photo)
                 VALUES (?, ?, ?, ?,
                         ?, ?, ?)`;

    const params = [
        cpf, name, society_code, share_amount,
        uploadedFiles.aadhaar_copy, uploadedFiles.pan_copy, uploadedFiles.employee_photo
    ];

    db.run(sql, params, function (err) {
        if (err) {
            console.error(err.message);
            res.status(500).send("Error saving employee data");
            return;
        }

        // Employee saved successfully
        res.redirect('/employees');
    });
});

// ==================== LOAN UPDATE ====================
app.get('/loan_update/:loan_id', (req, res) => {
    const loanId = req.params.loan_id;
    db.get(`SELECT *, strftime('%Y-%m-%d', application_date) AS application_date,
                   strftime('%Y-%m-%d', disburstment_date) AS disburstment_date,
                   strftime('%Y-%m-%d', end_date) AS end_date,
                   strftime('%Y-%m-%d', clossing_date) AS clossing_date
            FROM loan WHERE loan_id = ?`, [loanId], (err, loan) => {
        if (err) return res.status(500).send('Error fetching loan: ' + err.message);
        if (!loan) return res.status(404).send('Loan not found');
        res.render('loan_update', { loan });
    });
});

app.post('/loan_update/:loan_id', uploadLoanDocs.single('cheque_photo'), (req, res) => {
    const loanId = req.params.loan_id;
    const chequePhoto = req.file ? req.file.filename : (req.body.cheque_photo_old || null);
    const values = [
        req.body.loan_amount, req.body.roi, req.body.loan_type, req.body.tenure,
        req.body.application_date, req.body.disburstment_date, req.body.end_date,
        req.body.clossing_date || null, req.body.EMI_amount, req.body.total_emis,
        req.body.remaining_emis, req.body.remaining_loan, req.body.remaining_principal,
        req.body.interest_paid, req.body.cheque_number, chequePhoto, req.body.status, loanId
    ];

    db.run(`UPDATE loan SET loan_amount = ?, roi = ?, loan_type = ?, tenure = ?,
             application_date = ?, disburstment_date = ?, end_date = ?, clossing_date = ?,
             EMI_amount = ?, total_emis = ?, remaining_emis = ?, remaining_loan = ?,
             remaining_principal = ?, interest_paid = ?, cheque_number = ?, cheque_photo = ?,
             status = ? WHERE loan_id = ?`, values, (err) => {
        if (err) return res.status(500).send('Error updating loan: ' + err.message);
        res.redirect('/loans');
    });
});

// ==================== EMI TRANSACTIONS ====================
app.get('/add_emi/:loan_id?', (req, res) => {
    const loanId = req.params.loan_id || '';
    if (loanId) {
        db.get('SELECT loan_id FROM loan WHERE loan_id = ?', [loanId], (err, loan) => {
            if (err) return res.status(500).send(err.message);
            if (!loan) return res.status(404).send('Loan not found');
            res.render('add_emi', { loan_id: loanId });
        });
    } else {
        res.render('add_emi', { loan_id: loanId });
    }
});

app.post('/add_emi', (req, res) => {
    const loanId = Number(req.body.loan_id);
    const emiDate = req.body.emi_date;
    const emiType = req.body.emi_type || 'regular';

    if (!loanId || !emiDate) return res.status(400).send('Loan ID and EMI date are required');

    db.get('SELECT * FROM loan WHERE loan_id = ?', [loanId], (err, loan) => {
        if (err) return res.status(500).send(err.message);
        if (!loan) return res.status(404).send('Loan not found');

        const emiCount = emiType === 'double' ? 2 : (emiType === 'skip' ? 0 : 1);
        const emiAmount = emiType === 'skip' ? 0 : (emiType === 'double' ? Number(loan.EMI_amount) * 2 : Number(loan.EMI_amount));
        const remainingLoan = Math.max(0, Number(loan.remaining_loan || loan.loan_amount) - emiAmount);
        const remainingEmis = Math.max(0, Number(loan.remaining_emis || loan.total_emis) - emiCount);

        db.run(`INSERT INTO emi_transactions
                (cpf_number, loan_id, emi_date, emi_amount, principal_component,
                 interest_component, remaining_loan, remaining_emis, status)
                VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?)`,
            [loan.cpf_number, loanId, emiDate, emiAmount, remainingLoan, remainingEmis,
             emiType === 'skip' ? 'Skipped' : 'Paid'], (insertErr) => {
                if (insertErr) return res.status(500).send('Error adding EMI: ' + insertErr.message);

                db.run('UPDATE loan SET remaining_loan = ?, remaining_emis = ?, status = ? WHERE loan_id = ?',
                    [remainingLoan, remainingEmis, remainingLoan <= 0 ? 'Closed' : loan.status, loanId],
                    (updateErr) => {
                        if (updateErr) return res.status(500).send('Error updating loan: ' + updateErr.message);
                        res.redirect('/list_emi?loan_id=' + loanId);
                    });
            });
    });
});

app.get('/modify_emi/:emi_id', (req, res) => {
    db.get('SELECT *, strftime("%Y-%m-%d", emi_date) AS emi_date FROM emi_transactions WHERE emi_id = ?', [req.params.emi_id], (err, emi) => {
        if (err) return res.status(500).send(err.message);
        if (!emi) return res.status(404).send('EMI transaction not found');
        res.render('update_emi', { emi });
    });
});

app.post('/modify_emi', (req, res) => {
    const emiId = req.body.emi_id;
    db.run(`UPDATE emi_transactions SET loan_id = ?, emi_date = ?, emi_amount = ?,
            remaining_loan = ?, remaining_emis = ? WHERE emi_id = ?`,
        [req.body.loan_id, req.body.emi_date, req.body.emi_amount,
         req.body.remaining_loan, req.body.remaining_emis, emiId], (err) => {
            if (err) return res.status(500).send('Error modifying EMI: ' + err.message);
            res.redirect('/list_emi?loan_id=' + req.body.loan_id);
        });
});

app.post('/delete_emi', (req, res) => {
    db.get('SELECT loan_id FROM emi_transactions WHERE emi_id = ?', [req.body.emi_id], (err, emi) => {
        if (err) return res.status(500).send(err.message);
        db.run('DELETE FROM emi_transactions WHERE emi_id = ?', [req.body.emi_id], (deleteErr) => {
            if (deleteErr) return res.status(500).send('Error deleting EMI: ' + deleteErr.message);
            res.redirect(emi ? '/list_emi?loan_id=' + emi.loan_id : '/list_emi');
        });
    });
});

app.get('/list_emi/:loan_id', (req, res) => {
    const loanId = req.params.loan_id;
    db.all(`SELECT emi_id, loan_id, emi_date, emi_amount, remaining_loan, remaining_emis
            FROM emi_transactions WHERE loan_id = ?
            ORDER BY emi_date DESC, emi_id DESC`, [loanId], (err, emis) => {
        if (err) return res.status(500).send(err.message);
        res.render('list_emi', { emis, loan_id: Number(loanId) });
    });
});

app.get('/list_emi', (req, res) => {
    const loanId = req.query.loan_id;
    const sql = loanId
        ? `SELECT emi_id, loan_id, emi_date, emi_amount, remaining_loan, remaining_emis FROM emi_transactions WHERE loan_id = ? ORDER BY emi_date DESC, emi_id DESC`
        : `SELECT emi_id, loan_id, emi_date, emi_amount, remaining_loan, remaining_emis FROM emi_transactions ORDER BY emi_date DESC, emi_id DESC`;
    db.all(sql, loanId ? [loanId] : [], (err, emis) => {
        if (err) return res.status(500).send(err.message);
        res.render('list_emi', { emis, loan_id: loanId ? Number(loanId) : null });
    });
});

// ==================== HEADER NAVIGATION ====================
app.get('/home', (req, res) => {
    db.get(`SELECT
        (SELECT COUNT(*) FROM employee) AS total_employees,
        (SELECT COALESCE(SUM(share_amount), 0) FROM employee) AS total_share_amount,
        (SELECT COALESCE(SUM(loan_amount), 0) FROM loan) AS total_loan_amount,
        (SELECT COALESCE(SUM(remaining_principal), 0) FROM loan) AS total_remaining_principal`, [], (err, summary) => {
        if (err) return res.status(500).send('Database query failed: ' + err.message);
        res.render('home', {
            total_employees: summary.total_employees,
            total_kkn: 0,
            total_share_amount: summary.total_share_amount,
            total_loan_amount: summary.total_loan_amount,
            total_remaining_principal: summary.total_remaining_principal
        });
    });
});

app.get('/reports', (req, res) => {
    db.get(`SELECT
        (SELECT COUNT(*) FROM employee) AS totalEmployees,
        (SELECT COUNT(DISTINCT cpf_number) FROM loan) AS withLoans`, [], (err, summary) => {
        if (err) return res.status(500).send('Database query failed: ' + err.message);
        db.all('SELECT loan_type, COUNT(*) AS loan_count FROM loan GROUP BY loan_type', [], (loanErr, loanTypes) => {
            if (loanErr) return res.status(500).send('Database query failed: ' + loanErr.message);
            res.render('reports', {
                totalEmployees: summary.totalEmployees,
                withLoans: summary.withLoans,
                withoutLoans: summary.totalEmployees - summary.withLoans,
                loanTypeData: loanTypes
            });
        });
    });
});

app.get('/help', (req, res) => {
    res.render('help');
});

// ==================== BULK EMI IMPORT ====================
function ensureSocietyCode() {
    db.all('PRAGMA table_info(employee)', [], (err, columns) => {
        if (!err && !columns.some(column => column.name === 'society_code')) {
            db.run('ALTER TABLE employee ADD COLUMN society_code TEXT');
        }
    });
}
ensureSocietyCode();

function importHeaderIndex(row) {
    const normalized = row.map(value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim());
    const find = names => {
        for (let i = 0; i < normalized.length; i += 1) {
            if (names.some(name => normalized[i] === name || normalized[i].includes(name))) return i;
        }
        return -1;
    };
    return {
        name: find(['employee name', 'name']),
        cpf: find(['cpf number', 'cpf no', 'cpf']),
        society: find(['society code', 'society']),
        amount: find(['amount', 'emi amount'])
    };
}

function importTransactionDate(text) {
    const value = String(text || '').trim();
    let match = value.match(/(\d{1,2})[.\/\-](\d{1,2})[.\/\-](\d{4})/);
    if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
    match = value.match(/(\d{4})[.\/\-](\d{1,2})[.\/\-](\d{1,2})/);
    return match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : null;
}

app.get('/emi_import', (req, res) => {
    res.render('emi_import', { errors: [], success: null, importId: null, records: [], transactionDate: null });
});

app.post('/emi_import/upload', bulkImportUpload.single('import_file'), (req, res) => {
    if (!req.file) return res.status(400).render('emi_import', { errors: ['Please select a file.'], success: null, importId: null, records: [], transactionDate: null });

    let rows;
    try {
        const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellText: true, cellDates: true });
        rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: '', raw: true });
    } catch (error) {
        return res.status(400).render('emi_import', { errors: ['Could not read uploaded file: ' + error.message], success: null, importId: null, records: [], transactionDate: null });
    }

    const transactionDate = importTransactionDate(rows[0] && rows[0][0]);
    if (!transactionDate) return res.status(400).render('emi_import', { errors: ['The first row, first column must contain a valid transaction date.'], success: null, importId: null, records: [], transactionDate: null });

    let headerIndex = -1;
    let headers = null;
    for (let i = 0; i < rows.length; i += 1) {
        const candidate = importHeaderIndex(rows[i]);
        if (candidate.name >= 0 && candidate.cpf >= 0 && candidate.society >= 0 && candidate.amount >= 0) {
            headerIndex = i;
            headers = candidate;
            break;
        }
    }
    if (headerIndex < 0) return res.status(400).render('emi_import', { errors: ['Required columns not found: Employee Name, CPF Number, Society Code, Amount.'], success: null, importId: null, records: [], transactionDate: null });

    const records = [];
    const errors = [];
    for (let i = headerIndex + 1; i < rows.length; i += 1) {
        const row = rows[i];
        if (!row || row.every(value => String(value || '').trim() === '')) continue;
        const name = String(row[headers.name] || '').trim();
        const cpfNumber = String(row[headers.cpf] || '').trim();
        const societyCode = String(row[headers.society] || '').trim();
        const amount = Number(String(row[headers.amount] || '').replace(/[,₹\s]/g, ''));
        if (!name || !cpfNumber || !societyCode) errors.push(`Row ${i + 1}: Name, CPF Number and Society Code are required.`);
        else if (!Number.isFinite(amount) || amount <= 0) errors.push(`Row ${i + 1}: Amount is invalid.`);
        else records.push({ name, cpfNumber, societyCode, amount });
    }
    if (errors.length) return res.status(400).render('emi_import', { errors, success: null, importId: null, records: [], transactionDate: null });
    if (!records.length) return res.status(400).render('emi_import', { errors: ['No transaction rows were found.'], success: null, importId: null, records: [], transactionDate: null });

    const importId = crypto.randomUUID();
    pendingEmiImports.set(importId, { transactionDate, records });

    let completed = 0;
    records.forEach(record => {
        record.importable = false;
        record.skipReason = '';

        db.get('SELECT cpf_number FROM employee WHERE cpf_number = ?', [record.cpfNumber], (employeeErr, employee) => {
            if (employeeErr) {
                record.skipReason = 'Database error while checking employee';
            } else if (!employee) {
                record.skipReason = 'Employee not found';
            } else {
                db.all('SELECT * FROM loan WHERE cpf_number = ? ORDER BY loan_id DESC', [record.cpfNumber], (loanErr, loans) => {
                    if (loanErr) {
                        record.skipReason = 'Database error while checking loan';
                    } else if (!loans.length) {
                        record.skipReason = 'Loan not found';
                    } else {
                        const selectedLoan = loans.find(item => Number(item.EMI_amount) === record.amount) || loans[0];
                        db.get(`SELECT emi_id FROM emi_transactions
                                WHERE cpf_number = ? AND loan_id = ? AND emi_date = ? AND emi_amount = ?`,
                            [record.cpfNumber, selectedLoan.loan_id, transactionDate, record.amount], (duplicateErr, duplicate) => {
                                if (duplicateErr) {
                                    record.skipReason = 'Database error while checking duplicate';
                                } else if (duplicate) {
                                    record.skipReason = 'Already imported for this date';
                                } else {
                                    record.importable = true;
                                }
                                completed += 1;
                                if (completed === records.length) {
                                    res.render('emi_import', { errors: [], success: null, importId, records, transactionDate });
                                }
                            });
                        return;
                    }
                    completed += 1;
                    if (completed === records.length) {
                        res.render('emi_import', { errors: [], success: null, importId, records, transactionDate });
                    }
                });
                return;
            }

            completed += 1;
            if (completed === records.length) {
                res.render('emi_import', { errors: [], success: null, importId, records, transactionDate });
            }
        });
    });
});

app.post('/emi_import/confirm', (req, res) => {
    const pending = pendingEmiImports.get(req.body.import_id);
    if (!pending) return res.status(400).render('emi_import', { errors: ['This preview has expired or was already submitted.'], success: null, importId: null, records: [], transactionDate: null });

    db.serialize(() => {
        db.run('BEGIN TRANSACTION');
        let completed = 0;
        let inserted = 0;
        let skipped = 0;

        const finish = () => db.run('COMMIT', (commitErr) => {
            pendingEmiImports.delete(req.body.import_id);
            if (commitErr) return res.status(500).render('emi_import', { errors: [commitErr.message], success: null, importId: null, records: [], transactionDate: null });

            let message = `Successfully imported ${inserted} EMI transaction${inserted === 1 ? '' : 's'}.`;
            if (skipped > 0) message += ` Skipped ${skipped} record${skipped === 1 ? '' : 's'} because the employee or matching loan was not found.`;
            res.render('emi_import', { errors: [], success: message, importId: null, records: [], transactionDate: null });
        });

        pending.records.forEach(record => {
            db.get('SELECT cpf_number FROM employee WHERE cpf_number = ?', [record.cpfNumber], (employeeErr, employee) => {
                if (employeeErr) {
                    db.run('ROLLBACK');
                    return res.status(500).render('emi_import', { errors: [employeeErr.message], success: null, importId: null, records: [], transactionDate: null });
                }

                if (!employee) {
                    skipped += 1;
                    completed += 1;
                    if (completed === pending.records.length) finish();
                    return;
                }

                db.all('SELECT * FROM loan WHERE cpf_number = ? ORDER BY loan_id DESC', [record.cpfNumber], (loanErr, loans) => {
                    if (loanErr) {
                        db.run('ROLLBACK');
                        return res.status(500).render('emi_import', { errors: [loanErr.message], success: null, importId: null, records: [], transactionDate: null });
                    }

                    if (!loans.length) {
                        skipped += 1;
                        completed += 1;
                        if (completed === pending.records.length) finish();
                        return;
                    }

                    const selectedLoan = loans.find(item => Number(item.EMI_amount) === record.amount) || loans[0];

                    db.get(`SELECT emi_id FROM emi_transactions
                            WHERE cpf_number = ? AND loan_id = ? AND emi_date = ? AND emi_amount = ?`,
                        [record.cpfNumber, selectedLoan.loan_id, pending.transactionDate, record.amount], (duplicateErr, duplicate) => {
                            if (duplicateErr) {
                                db.run('ROLLBACK');
                                return res.status(500).render('emi_import', { errors: [duplicateErr.message], success: null, importId: null, records: [], transactionDate: null });
                            }

                            if (duplicate) {
                                skipped += 1;
                                completed += 1;
                                if (completed === pending.records.length) finish();
                                return;
                            }

                            db.run(`INSERT INTO emi_transactions
                                    (cpf_number, loan_id, emi_date, emi_amount, principal_component,
                                     interest_component, remaining_loan, remaining_emis, status)
                                    VALUES (?, ?, ?, ?, 0, 0, ?, ?, 'Paid')`,
                                [record.cpfNumber, selectedLoan.loan_id, pending.transactionDate, record.amount,
                                 Math.max(0, Number(selectedLoan.remaining_loan || 0) - record.amount),
                                 Math.max(0, Number(selectedLoan.remaining_emis || 0) - 1)], insertErr => {
                                    if (insertErr) {
                                        db.run('ROLLBACK');
                                        return res.status(500).render('emi_import', { errors: [insertErr.message], success: null, importId: null, records: [], transactionDate: null });
                                    }

                                    db.run('UPDATE loan SET remaining_loan = remaining_loan - ? WHERE loan_id = ?',
                                        [record.amount, selectedLoan.loan_id], updateErr => {
                                            if (updateErr) {
                                                db.run('ROLLBACK');
                                                return res.status(500).render('emi_import', { errors: [updateErr.message], success: null, importId: null, records: [], transactionDate: null });
                                            }
                                            inserted += 1;
                                            completed += 1;
                                            if (completed === pending.records.length) finish();
                                        });
                                });
                        });
                });
            });
        });
    });
});

// ==================== BULK EMPLOYEE IMPORT ====================
function employeeTemplateHeaderIndex(row) {
    const normalized = row.map(value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim());
    const find = names => {
        for (let i = 0; i < normalized.length; i += 1) {
            if (names.some(name => normalized[i] === name || normalized[i].includes(name))) return i;
        }
        return -1;
    };
    return {
        cpf: find(['cpf number', 'cpf', 'cpf no']), name: find(['employee name', 'name']),
        society: find(['society code', 'society']), share: find(['share amount', 'share']),
        address: find(['address']), pin: find(['pin', 'pincode', 'postal code']), phone: find(['phone', 'mobile']),
        dob: find(['date of birth', 'dob']), joining: find(['joining date']), location: find(['working location', 'location']),
        aadhaar: find(['aadhaar number', 'aadhaar']), pan: find(['pan number', 'pan']), email: find(['email id', 'email'])
    };
}

function parseEmployeeDate(value) {
    if (value instanceof Date) {
        return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    }
    const text = String(value || '').trim();
    let match = text.match(/(\d{1,2})[.\/\-](\d{1,2})[.\/\-](\d{4})/);
    if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
    match = text.match(/(\d{4})[.\/\-](\d{1,2})[.\/\-](\d{1,2})/);
    return match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : text;
}

app.get('/employee_import/template', (req, res) => {
    const workbook = XLSX.utils.book_new();
    const headers = [['CPF Number', 'Employee Name', 'Society Code', 'Share Amount', 'Address', 'Pin', 'Phone', 'Date of Birth', 'Joining Date', 'Working Location', 'Aadhaar Number', 'PAN Number', 'Email ID']];
    const sample = [['EMP0001', 'Sample Employee', 'C197', 1000, 'Sample Address', '413001', '9876543210', '01-01-1990', '01-04-2020', 'Bhoom', '123456789012', 'ABCDE1234F', 'employee@example.com']];
    const sheet = XLSX.utils.aoa_to_sheet(headers.concat(sample));
    sheet['!cols'] = headers[0].map(() => ({ wch: 18 }));
    XLSX.utils.book_append_sheet(workbook, sheet, 'Employees');
    const dir = path.join(__dirname, 'public', 'templates');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'employee_import_template.xls');
    XLSX.writeFile(workbook, file, { bookType: 'biff8' });
    res.download(file, 'employee_import_template.xls');
});

app.get('/employee_import', (req, res) => {
    res.render('employee_import', { errors: [], success: null, importId: null, records: [] });
});

app.post('/employee_import/upload', bulkImportUpload.single('employee_file'), (req, res) => {
    if (!req.file) return res.status(400).render('employee_import', { errors: ['Please select an employee spreadsheet.'], success: null, importId: null, records: [] });

    let rows;
    try {
        const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellText: true, cellDates: true });
        if (!workbook.SheetNames.length) throw new Error('The workbook contains no worksheets.');
        rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: '', raw: true });
    } catch (error) {
        return res.status(400).render('employee_import', { errors: ['Could not read uploaded file: ' + error.message], success: null, importId: null, records: [] });
    }

    let headerIndex = -1;
    let headers = null;
    for (let i = 0; i < rows.length; i += 1) {
        const candidate = employeeTemplateHeaderIndex(rows[i]);
        if (candidate.cpf >= 0 && candidate.name >= 0) { headerIndex = i; headers = candidate; break; }
    }
    if (headerIndex < 0) return res.status(400).render('employee_import', { errors: ['Required columns not found: CPF Number and Employee Name.'], success: null, importId: null, records: [] });

    const records = [];
    const errors = [];
    for (let i = headerIndex + 1; i < rows.length; i += 1) {
        const row = rows[i];
        if (!row || row.every(value => String(value || '').trim() === '')) continue;
        const cpfNumber = String(row[headers.cpf] || '').trim();
        const name = String(row[headers.name] || '').trim();
        if (!cpfNumber || !name) { errors.push(`Row ${i + 1}: CPF Number and Employee Name are required.`); continue; }
        const value = index => index >= 0 ? String(row[index] || '').trim() : '';
        const shareAmount = headers.share >= 0 ? Number(String(row[headers.share] || 0).replace(/[,₹\s]/g, '')) : 0;
        records.push({ cpfNumber, name, societyCode: value(headers.society), shareAmount: Number.isFinite(shareAmount) ? shareAmount : 0,
            address: value(headers.address), pin: value(headers.pin), phone: value(headers.phone), dob: parseEmployeeDate(row[headers.dob]),
            joiningDate: parseEmployeeDate(row[headers.joining]), workingLocation: value(headers.location), aadhaarNumber: value(headers.aadhaar),
            panNumber: value(headers.pan), emailId: value(headers.email) });
    }
    if (errors.length) return res.status(400).render('employee_import', { errors, success: null, importId: null, records: [] });
    if (!records.length) return res.status(400).render('employee_import', { errors: ['No employee rows were found.'], success: null, importId: null, records: [] });

    let completed = 0;
    records.forEach(record => {
        record.addable = false;
        record.status = '';
        db.get('SELECT cpf_number FROM employee WHERE cpf_number = ?', [record.cpfNumber], (err, employee) => {
            if (err) record.status = 'Database error';
            else if (employee) record.status = 'Employee already exists';
            else { record.addable = true; record.status = 'Ready to add'; }
            completed += 1;
            if (completed === records.length) {
                const importId = crypto.randomUUID();
                pendingEmployeeImports.set(importId, { records });
                res.render('employee_import', { errors: [], success: null, importId, records });
            }
        });
    });
});

app.post('/employee_import/confirm', (req, res) => {
    const pending = pendingEmployeeImports.get(req.body.import_id);
    if (!pending) return res.status(400).render('employee_import', { errors: ['This preview has expired or was already submitted.'], success: null, importId: null, records: [] });

    let completed = 0;
    let inserted = 0;
    let skipped = 0;

    db.serialize(() => {
        db.run('BEGIN TRANSACTION');
        pending.records.forEach(record => {
            if (!record.addable) {
                skipped += 1;
                completed += 1;
                if (completed === pending.records.length) {
                    db.run('COMMIT', commitErr => {
                        pendingEmployeeImports.delete(req.body.import_id);
                        if (commitErr) return res.status(500).render('employee_import', { errors: [commitErr.message], success: null, importId: null, records: [] });
                        res.render('employee_import', { errors: [], success: `Successfully added ${inserted} employee${inserted === 1 ? '' : 's'}; skipped ${skipped}.`, importId: null, records: [] });
                    });
                }
                return;
            }

            db.run(`INSERT INTO employee
                    (cpf_number, name, address, pin, phone, dob, joining_date, share_amount,
                     working_location, aadhaar_number, pan_number, employee_photo, email_id, society_code)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
                [record.cpfNumber, record.name, record.address, record.pin, record.phone, record.dob,
                 record.joiningDate, record.shareAmount, record.workingLocation, record.aadhaarNumber,
                 record.panNumber, record.emailId, record.societyCode], err => {
                    if (err) skipped += 1;
                    else inserted += 1;
                    completed += 1;
                    if (completed === pending.records.length) {
                        db.run('COMMIT', commitErr => {
                            pendingEmployeeImports.delete(req.body.import_id);
                            if (commitErr) return res.status(500).render('employee_import', { errors: [commitErr.message], success: null, importId: null, records: [] });
                            res.render('employee_import', { errors: [], success: `Successfully added ${inserted} employee${inserted === 1 ? '' : 's'}; skipped ${skipped}.`, importId: null, records: [] });
                        });
                    }
                });
        });
    });
});

// ==================== DETAILED EMPLOYEE LOAN REPORT ====================
function getDetailedEmployeeLoanReport(callback) {
    const sql = `SELECT e.cpf_number, e.name, e.society_code, e.share_amount,
                        l.loan_id, l.loan_amount, l.roi, l.loan_type, l.tenure,
                        l.application_date, l.disburstment_date, l.end_date, l.clossing_date,
                        l.EMI_amount, l.total_emis, l.remaining_emis, l.remaining_loan,
                        l.remaining_principal, l.interest_paid, l.status
                 FROM employee e
                 LEFT JOIN loan l ON l.cpf_number = e.cpf_number
                 ORDER BY e.cpf_number, l.loan_id`;
    db.all(sql, [], (err, rows) => {
        if (err) return callback(err);
        db.all(`SELECT loan_id, cpf_number, emi_date, emi_amount, remaining_loan,
                       remaining_emis, status
                FROM emi_transactions
                ORDER BY loan_id, emi_date, emi_id`, [], (emiErr, emiRows) => {
            if (emiErr) return callback(emiErr);
            const emiMap = new Map();
            emiRows.forEach(emi => {
                if (!emiMap.has(emi.loan_id)) emiMap.set(emi.loan_id, []);
                emiMap.get(emi.loan_id).push(emi);
            });

            const report = rows.map(row => {
                const emis = row.loan_id == null ? [] : (emiMap.get(row.loan_id) || []);
                const paid = emis.filter(item => item.status !== 'Skipped');
                const skipped = emis.filter(item => item.status === 'Skipped');
                const paidEmis = paid.length;
                const paidAmount = paid.reduce((sum, item) => sum + Number(item.emi_amount || 0), 0);
                const scheduledEmi = Number(row.EMI_amount || 0);
                const additionalPaid = paid.reduce((sum, item) => sum + Math.max(0, Number(item.emi_amount || 0) - scheduledEmi), 0);
                const totalInterest = scheduledEmi * Number(row.total_emis || 0) - Number(row.loan_amount || 0);
                const remainingInterest = Math.max(0, Number(row.remaining_loan || 0) - Number(row.remaining_principal || 0));
                const paidPrincipal = Math.max(0, Number(row.loan_amount || 0) - Number(row.remaining_principal || 0));
                const completion = Number(row.total_emis || 0) > 0 ? Math.min(100, (paidEmis / Number(row.total_emis)) * 100) : 0;

                let statusSummary = row.loan_id == null ? 'No Loan' : (row.status || 'Active');
                if (row.loan_id != null) {
                    if (Number(row.remaining_loan || 0) <= 0 || String(row.status).toLowerCase().includes('closed')) statusSummary = 'Loan Closed';
                    else if (skipped.length > 0) statusSummary = 'Attention: EMI Skipped';
                    else if (completion >= 75) statusSummary = 'Near Completion';
                    else statusSummary = 'On Track';
                }

                return {
                    cpfNumber: row.cpf_number, employeeName: row.name, societyCode: row.society_code || '',
                    shareAmount: Number(row.share_amount || 0), loanId: row.loan_id == null ? '' : row.loan_id,
                    loanType: row.loan_type || '', loanAmount: Number(row.loan_amount || 0), roi: Number(row.roi || 0),
                    tenure: Number(row.tenure || 0), disbursementDate: row.disburstment_date || '', endDate: row.end_date || '',
                    emiAmount: scheduledEmi, totalEmis: Number(row.total_emis || 0), paidEmis,
                    skippedEmis: skipped.length, remainingEmis: Number(row.remaining_emis || 0),
                    remainingPrincipal: Number(row.remaining_principal || 0), interestPaid: Number(row.interest_paid || 0),
                    totalInterest: Math.max(0, totalInterest), remainingInterest, paidPrincipal, paidAmount,
                    additionalPaid, completion: Number(completion.toFixed(1)), loanStatus: row.status || '', statusSummary
                };
            });
            callback(null, report);
        });
    });
}

app.get('/reports/employee-loans', (req, res) => {
    getDetailedEmployeeLoanReport((err, report) => {
        if (err) return res.status(500).send('Could not build report: ' + err.message);
        res.render('employee_loan_report', { report });
    });
});

app.get('/reports/employee-loans/export/xls', (req, res) => {
    getDetailedEmployeeLoanReport((err, report) => {
        if (err) return res.status(500).send(err.message);
        const headers = ['CPF Number','Employee Name','Society Code','Share Amount','Loan ID','Loan Type','Loan Amount','ROI %','Tenure','Disbursement Date','End Date','Scheduled EMI','Total EMIs','Paid EMIs','Skipped EMIs','Remaining EMIs','Paid Principal','Remaining Principal','Interest Paid','Remaining Interest','Total Interest','Amount Paid','Additional EMI Paid','Completion %','Loan Status','Smart Status'];
        const rows = report.map(row => [row.cpfNumber,row.employeeName,row.societyCode,row.shareAmount,row.loanId,row.loanType,row.loanAmount,row.roi,row.tenure,row.disbursementDate,row.endDate,row.emiAmount,row.totalEmis,row.paidEmis,row.skippedEmis,row.remainingEmis,row.paidPrincipal,row.remainingPrincipal,row.interestPaid,row.remainingInterest,row.totalInterest,row.paidAmount,row.additionalPaid,row.completion,row.loanStatus,row.statusSummary]);
        const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        sheet['!cols'] = headers.map((_, i) => ({ wch: i === 1 ? 24 : 16 }));
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, sheet, 'Employee Loan Report');
        const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
        res.setHeader('Content-Disposition', 'attachment; filename="employee_loan_report.xlsx"');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.send(buffer);
    });
});

app.get('/reports/employee-loans/export/pdf', (req, res) => {
    getDetailedEmployeeLoanReport((err, report) => {
        if (err) return res.status(500).send(err.message);

        const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 24 });
        res.setHeader('Content-Disposition', 'attachment; filename="employee_loan_report.pdf"');
        res.setHeader('Content-Type', 'application/pdf');
        doc.pipe(res);

        const pageWidth = doc.page.width - 48;
        const columns = [
            { label: 'Employee', width: 100, value: r => r.employeeName || 'Unknown' },
            { label: 'CPF', width: 55, value: r => r.cpfNumber },
            { label: 'Society', width: 42, value: r => r.societyCode || '-' },
            { label: 'Loan', width: 45, value: r => r.loanId === '' ? '-' : String(r.loanId) },
            { label: 'Loan Amt', width: 70, value: r => r.loanAmount.toFixed(2) },
            { label: 'EMI', width: 58, value: r => r.emiAmount.toFixed(2) },
            { label: 'Paid', width: 48, value: r => `${r.paidEmis}/${r.totalEmis}` },
            { label: 'Skipped', width: 48, value: r => String(r.skippedEmis) },
            { label: 'Rem EMI', width: 58, value: r => String(r.remainingEmis) },
            { label: 'Rem Principal', width: 72, value: r => r.remainingPrincipal.toFixed(2) },
            { label: 'Rem Interest', width: 72, value: r => r.remainingInterest.toFixed(2) },
            { label: 'Additional', width: 62, value: r => r.additionalPaid.toFixed(2) },
            { label: 'Status', width: 66, value: r => r.statusSummary }
        ];

        function drawTitle() {
            doc.font('Helvetica-Bold').fontSize(15).fillColor('#111111').text('Employee and Loan Current State Report', 24, 24, { width: pageWidth, align: 'center' });
            doc.font('Helvetica').fontSize(8).fillColor('#555555').text(`Generated: ${new Date().toLocaleString()} | Total Records: ${report.length}`, 24, 43, { width: pageWidth, align: 'center' });
            return 62;
        }

        function drawHeader(y) {
            let x = 24;
            columns.forEach(column => {
                doc.rect(x, y, column.width, 30).fillAndStroke('#343a40', '#111111');
                doc.font('Helvetica-Bold').fontSize(7).fillColor('#ffffff').text(column.label, x + 3, y + 9, { width: column.width - 6, height: 18, align: 'center', ellipsis: true });
                x += column.width;
            });
            return y + 30;
        }

        let y = drawTitle();
        y = drawHeader(y);

        report.forEach((row, index) => {
            if (y + 28 > doc.page.height - 24) {
                doc.addPage();
                y = drawTitle();
                y = drawHeader(y);
            }

            let background = index % 2 === 0 ? '#ffffff' : '#f3f6f8';
            if (row.statusSummary === 'Attention: EMI Skipped') background = '#fff3cd';
            if (row.statusSummary === 'Loan Closed') background = '#d1ecf1';
            if (row.statusSummary === 'No Loan') background = '#f8d7da';

            let x = 24;
            columns.forEach(column => {
                doc.rect(x, y, column.width, 28).fillAndStroke(background, '#666666');
                doc.font('Helvetica').fontSize(7).fillColor('#111111').text(String(column.value(row)), x + 3, y + 7, { width: column.width - 6, height: 16, align: 'center', ellipsis: true });
                x += column.width;
            });
            y += 28;
        });

        doc.end();
    });
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});