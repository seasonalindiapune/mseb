const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bodyParser = require('body-parser');
const multer = require('multer');
const upload = multer({ dest: 'public/uploads/' });


const app = express();
const db = new sqlite3.Database('./data/database.db');

app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
    
// Create tables
// Routes
app.get('/', (req, res) => {
    res.redirect('/employees');
});

app.get('/employees', (req, res) => {
	list_qry = "select e.name, e.cpf_number, sum(l.EMI_amount+ e.share_amount+e.kkn) as current_month_ded, sum(l.loan_amount) as loan_amount, sum(e.share_amount) as share_amount, sum(e.kkn) as kkn, sum(l.EMI_principal) as EMI_principal, sum(l.EMI_interest) as EMI_interest, count(l.loan_amount) as total_loans from employee as e, loan as l where e.cpf_number=l.cpf_number group by e.cpf_number ";
	list_qry = "select e.name, e.cpf_number, sum(l.EMI_amount+ e.share_amount+e.kkn) as current_month_ded, sum(l.loan_amount) as loan_amount, sum(e.share_amount) as share_amount, sum(e.kkn) as kkn, count(l.loan_amount) as total_loans from employee as e  left outer  join loan as l  on e.cpf_number=l.cpf_number group by e.cpf_number";
	list_qry = "select e.name, e.cpf_number, l.EMI_amount+ e.share_amount+e.kkn as current_month_ded, l.loan_amount as loan_amount, e.share_amount as share_amount, e.kkn as kkn, l.loan_amount as total_loans, EMI_amount, remaining_principal, roi from employee as e  left outer  join loan as l  on e.cpf_number=l.cpf_number order by e.cpf_number";
    db.all(list_qry, [], (err, employees) => {
        if (err) throw err;
        res.render('employees', { employees });
    });
});

app.get('/loans', (req, res) => {
    db.all("select loan_id, cpf_number,loan_amount,roi,loan_type,tenure,strftime('%d-%m-%Y', application_date) as application_date,strftime('%d-%m-%Y', disburstment_date) as disburstment_date,strftime('%d-%m-%Y', end_date) as end_date,strftime('%d-%m-%Y', clossing_date) as clossing_date,EMI_amount,total_emis,remaining_emis,remaining_loan,remaining_principal,interest_paid,cheque_number,cheque_photo,status from loan", [], (err, loans) => {
        if (err) throw err;
        res.render('loans', { loans });
    });
});


app.get('/home', (req, res) => {
    const sql = `
        SELECT 
            (SELECT COUNT(*) FROM Employee) AS total_employees,
            (SELECT SUM(kkn) FROM Employee) AS total_kkn,
            (SELECT SUM(share_amount) FROM Employee) AS total_share_amount,
            (SELECT SUM(loan_amount) FROM Loan) AS total_loan_amount,
            (SELECT SUM(remaining_principal) FROM Loan) AS total_remaining_principal
    `;

    db.get(sql, [], (err, row) => {
        if (err) {
            console.error(err.message);
            return res.status(500).send('Database query failed');
        }
        res.render('home', {
            total_employees: row.total_employees,
            total_kkn: row.total_kkn,
            total_share_amount: row.total_share_amount,
            total_loan_amount: row.total_loan_amount,
            total_remaining_principal: row.total_remaining_principal
        });
    });
});


app.get('/help', (req, res) => {
        res.render('help', {  });
});


app.get('/reports', (req, res) => {
  const sql = `
    SELECT 
      (SELECT COUNT(*) FROM employee) AS totalEmployees,
      (SELECT COUNT(DISTINCT cpf_number) FROM loan) AS withLoans,
      ((SELECT COUNT(*) FROM employee) - (SELECT COUNT(DISTINCT cpf_number) FROM loan)) AS withoutLoans
  `;

  db.get(sql, [], (err, summaryRow) => {
    if (err) {
      console.error(err.message);
      return res.status(500).send('Database query failed (summary)');
    }

    const loanTypeSql = `
      SELECT loan_type, COUNT(*) AS loan_count FROM loan GROUP BY loan_type `;

    db.all(loanTypeSql, [], (err, loanTypeRows) => {
      if (err) {
        console.error(err.message);
        return res.status(500).send('Database query failed (loan types)');
      }

      res.render('reports', {
        totalEmployees: summaryRow.totalEmployees,
        withLoans: summaryRow.withLoans,
        withoutLoans: summaryRow.withoutLoans,
        loanTypeData: loanTypeRows
      });
    });
  });
});

// Route to render the add employee form
app.get('/add_employee', (req, res) => {
    res.render('add_employee');
});

// Route to handle adding an employee
app.post('/add_employee', (req, res) => {
    const { name, address, pin, phone, dob, joining_date, kkn, share_amount } = req.body;
    const sql = `INSERT INTO Employee (name, address, pin, phone, dob, joining_date, kkn, share_amount)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    db.run(sql, [name, address, pin, phone, dob, joining_date, kkn, share_amount], function(err) {
        if (err) {
            return console.error(err.message);
        }
        res.redirect('/employees'); // Redirect to the employee list after adding
    });
});

// app.post('/add_loan', (req, res) => {
//     const { cpf_number, loan_amount, roi, loan_type, tenure, application_date, disburstment_date, end_date, clossing_date, EMI_amount, total_emis, remaining_emis, remaining_loan, remaining_principal, interest_paid, cheque_number, cheque_photo, status } = req.body;
//     db.run(`INSERT INTO Loan (cpf_number, loan_amount, roi, loan_type, tenure, application_date, disburstment_date, end_date, clossing_date, EMI_amount, total_emis, remaining_emis, remaining_loan, remaining_principal, interest_paid, cheque_number, cheque_photo, status)
//             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
//             [cpf_number, loan_amount, roi, loan_type, tenure, application_date, disburstment_date, end_date, clossing_date, EMI_amount, total_emis, remaining_emis, remaining_loan, remaining_principal, interest_paid, cheque_number, cheque_photo, status],
//             err => {
//                 if (err) throw err;
//                 res.redirect('/loans');
//             });
// });

// Route to render the update employee form
app.get('/update_employee/:cpf_number', (req, res) => {
    const cpf_number = req.params.cpf_number;
    const sql = `SELECT * FROM Employee WHERE cpf_number = ?`;
    db.get(sql, [cpf_number], (err, row) => {
        if (err) {
            return console.error(err.message);
        }
        res.render('update_employee', { employee: row });
    });
});

// Route to handle updating an employee
app.post('/update_employee/:cpf_number', (req, res) => {
    const cpf_number = req.params.cpf_number;
    const { name, address, pin, phone, dob, joining_date, kkn, share_amount } = req.body;
    const sql = `UPDATE Employee
                 SET name = ?, address = ?, pin = ?, phone = ?, dob = ?, joining_date = ?, kkn = ?, share_amount = ?
                 WHERE cpf_number = ?`;
    db.run(sql, [name, address, pin, phone, dob, joining_date, kkn, share_amount, cpf_number], function(err) {
        if (err) {
            return console.error(err.message);
        }
        res.redirect('/employees'); // Redirect to the employee list after updating
    });
});

// Render form to add a new loan
app.get('/loan_add/:id', (req, res) => {
    const empid = req.params.id;
    const sql = `SELECT name FROM Employee WHERE cpf_number = ?`;
    let name = '';
    db.get(sql, [empid], (err, row) => {
        if (err) {
            return console.error(err.message);
        }
        name = row.name;    
    })
    console.log(req.query);
    console.log(empid);
        db.all("select loan_id, cpf_number,loan_amount,roi,loan_type,tenure,strftime('%d-%m-%Y', application_date) as application_date,strftime('%d-%m-%Y', disburstment_date) as disburstment_date,strftime('%d-%m-%Y', end_date) as end_date,strftime('%d-%m-%Y', clossing_date) as clossing_date,EMI_amount,total_emis,remaining_emis,remaining_loan,remaining_principal,interest_paid,cheque_number,cheque_photo,status from loan WHERE cpf_number = ?", [empid], (err, loans) => {
        if (err) {
            console.error(err);
            res.status(500).send('Error fetching loan');
        } else {
            res.render('loan_add', { loans, empid, name });
        }
    });
});


// Handle adding a new loan
app.post('/loan_add/:id', upload.single('cheque_photo'), (req, res) => {
    const empid = req.params.id;
    const sql = `SELECT name FROM Employee WHERE cpf_number = ?`;
    let name = '';
    db.get(sql, [empid], (err, row) => {
        if (err) {
            return console.error(err.message);
        }
        name = row.name;
    })

    const { loan_amount, roi, loan_type, tenure, application_date, disburstment_date, end_date, clossing_date, EMI_amount, total_emis, remaining_emis, remaining_loan, remaining_principal, interest_paid, cheque_number, status } = req.body;
    const cheque_photo = req.file ? req.file.filename : '';

    db.run(`INSERT INTO Loan (cpf_number, loan_amount, roi, loan_type, tenure, application_date, disburstment_date, end_date, clossing_date, EMI_amount, total_emis, remaining_emis, remaining_loan, remaining_principal, interest_paid, cheque_number, cheque_photo, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [empid, loan_amount, roi, loan_type, tenure, application_date, disburstment_date, end_date, clossing_date, EMI_amount, total_emis, remaining_emis, remaining_loan, remaining_principal, interest_paid, cheque_number, cheque_photo, 'Active'],
        (err) => {
            if (err) {
                console.error(err);
                res.status(500).send('Error adding loan');
            } else {
                res.redirect('/loan_add/'+empid+"?name="+name);
            }
        }
    );
});

// Render form to update an existing loan
app.get('/loan_update/:id', (req, res) => {
    const loanId = req.params.id;
    db.get('SELECT * FROM Loan WHERE loan_id = ?', [loanId], (err, row) => {
        if (err) {
            console.error(err);
            res.status(500).send('Error fetching loan');
        } else {
            res.render('loan_update', { loan: row });
        }
    });
});

// Handle updating an existing loan
app.post('/loan_update/:id', upload.single('cheque_photo'), (req, res) => {
    const loanId = req.params.id;
    let { cpf_number, loan_amount, roi, loan_type, tenure, application_date, disburstment_date, end_date, clossing_date, EMI_amount, total_emis, remaining_emis, remaining_loan, remaining_principal, interest_paid, cheque_number, cheque_photo_old, status } = req.body;
    let cheque_photo = req.file ? req.file.filename : '';
    if (!cheque_photo)
    {
        cheque_photo = cheque_photo_old;        
    }

    db.run(`UPDATE Loan SET cpf_number = ?, loan_amount = ?, roi = ?, loan_type = ?, tenure = ?, application_date = ?, disburstment_date = ?, end_date = ?, clossing_date = ?, EMI_amount = ?, total_emis = ?, remaining_emis = ?, remaining_loan = ?, remaining_principal = ?, interest_paid = ?, cheque_number = ?, cheque_photo = ?, status = ? WHERE loan_id = ?`,
        [cpf_number, loan_amount, roi, loan_type, tenure, application_date, disburstment_date, end_date, clossing_date, EMI_amount, total_emis, remaining_emis, remaining_loan, remaining_principal, interest_paid, cheque_number, cheque_photo, status, loanId],
        (err) => {
            if (err) {
                console.error(err);
                res.status(500).send('Error updating loan');
            } else {
                res.redirect('/loans');
            }
        }
    );
});

app.post('/delete_employee/:cpf_number', (req, res) => {
    const { cpf_number } = req.params;
    db.run("DELETE FROM Employee WHERE cpf_number = ?", [cpf_number], err => {
        if (err) throw err;
        res.redirect('/employees');
    });
});

app.post('/delete_loan/:loan_id', (req, res) => {
    const { loan_id } = req.params;
    db.run("DELETE FROM Loan WHERE loan_id = ?", [loan_id], err => {
        if (err) throw err;
        res.redirect('/loans');
    });
});

// ---------------------------------------------------------------------------------------------
// Route to render the 'Add EMI Transaction' page
app.get('/add_emi', (req, res) => {
    res.render('add_emi'); // Ensure 'add_emi.ejs' is in the 'views' folder
});

// Route to handle form submission for adding an EMI transaction
app.post('/add_emi', (req, res) => {
    const { loan_id, emi_date, emi_amount, remaining_loan, remaining_emis } = req.body;
    const query = `INSERT INTO emi_transactions (loan_id, emi_date, emi_amount, remaining_loan, remaining_emis)
                   VALUES (?, ?, ?, ?, ?)`;
    
    db.run(query, [loan_id, emi_date, emi_amount, remaining_loan, remaining_emis], function(err) {
        if (err) {
            return res.status(500).send("Error adding EMI transaction: " + err.message);
        }
        res.redirect('/emi_list'); // Redirect to a list of EMIs or another relevant page
    });
});

// Route to render the 'Modify EMI Transaction' page
app.get('/modify_emi', (req, res) => {
    res.render('modify_emi'); // Ensure 'modify_emi.ejs' is in the 'views' folder
});

// Route to handle form submission for modifying an EMI transaction
app.post('/modify_emi', (req, res) => {
    const { emi_id, loan_id, emi_date, emi_amount, remaining_loan, remaining_emis } = req.body;
    const query = `UPDATE emi_transactions 
                   SET loan_id = ?, emi_date = ?, emi_amount = ?, remaining_loan = ?, remaining_emis = ?
                   WHERE emi_id = ?`;
    
    db.run(query, [loan_id, emi_date, emi_amount, remaining_loan, remaining_emis, emi_id], function(err) {
        if (err) {
            return res.status(500).send("Error modifying EMI transaction: " + err.message);
        }
        res.redirect('/emi_list'); // Redirect to a list of EMIs or another relevant page
    });
});

// Route to render the 'Delete EMI Transaction' page
app.get('/delete_emi', (req, res) => {
    res.render('delete_emi'); // Ensure 'delete_emi.ejs' is in the 'views' folder
});

// Route to handle form submission for deleting an EMI transaction
app.post('/delete_emi', (req, res) => {
    const { emi_id } = req.body;
    const query = `DELETE FROM emi_transactions WHERE emi_id = ?`;
    
    db.run(query, [emi_id], function(err) {
        if (err) {
            return res.status(500).send("Error deleting EMI transaction: " + err.message);
        }
        res.redirect('/emi_list'); // Redirect to a list of EMIs or another relevant page
    });
});

// Route to render the EMI list page
app.get('/list_emi', (req, res) => {
    const query = `SELECT * FROM emi_transactions`;

    db.all(query, [], (err, rows) => {
        if (err) {
            return res.status(500).send("Error retrieving EMI transactions: " + err.message);
        }
        res.render('list_emi', { emis: rows }); // Render the 'emi_list.ejs' page with data
    });
});
// =============================================================================================

app.listen(3000, () => {
    console.log('Server is running on http://localhost:3000');
});






// const express = require('express');
// const sqlite3 = require('sqlite3').verbose();
// const path = require('path');
// const bodyParser = require('body-parser');

// const app = express();
// const port = 3000;

// // Middleware
// app.use(bodyParser.urlencoded({ extended: true }));
// app.use(express.static(path.join(__dirname, 'public')));

// // Set up EJS as the templating engine
// app.set('view engine', 'ejs');
// app.set('views', path.join(__dirname, 'views'));

// // Initialize SQLite database
// const db = new sqlite3.Database(path.join(__dirname, 'data', 'database.db'));

// // Route to render the add employee form
// app.get('/add_employee', (req, res) => {
//     res.render('add_employee');
// });

// // Route to handle adding an employee
// app.post('/add_employee', (req, res) => {
//     const { name, address, pin, phone, dob, joining_date, kkn, share_amount } = req.body;
//     const sql = `INSERT INTO Employee (name, address, pin, phone, dob, joining_date, kkn, share_amount)
//                  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
//     db.run(sql, [name, address, pin, phone, dob, joining_date, kkn, share_amount], function(err) {
//         if (err) {
//             return console.error(err.message);
//         }
//         res.redirect('/employees'); // Redirect to the employee list after adding
//     });
// });

// // Route to render the update employee form
// app.get('/update_employee/:cpf_number', (req, res) => {
//     const cpf_number = req.params.cpf_number;
//     const sql = `SELECT * FROM Employee WHERE cpf_number = ?`;
//     db.get(sql, [cpf_number], (err, row) => {
//         if (err) {
//             return console.error(err.message);
//         }
//         res.render('update_employee', { employee: row });
//     });
// });

// // Route to handle updating an employee
// app.post('/update_employee/:cpf_number', (req, res) => {
//     const cpf_number = req.params.cpf_number;
//     const { name, address, pin, phone, dob, joining_date, kkn, share_amount } = req.body;
//     const sql = `UPDATE Employee
//                  SET name = ?, address = ?, pin = ?, phone = ?, dob = ?, joining_date = ?, kkn = ?, share_amount = ?
//                  WHERE cpf_number = ?`;
//     db.run(sql, [name, address, pin, phone, dob, joining_date, kkn, share_amount, cpf_number], function(err) {
//         if (err) {
//             return console.error(err.message);
//         }
//         res.redirect('/employees'); // Redirect to the employee list after updating
//     });
// });

// // Route to render the employee list
// app.get('/employees', (req, res) => {
//     const sql = `SELECT * FROM Employee`;
//     db.all(sql, [], (err, rows) => {
//         if (err) {
//             return console.error(err.message);
//         }
//         res.render('employees', { employees: rows });
//     });
// });

// // Start the server
// app.listen(port, () => {
//     console.log(`Server is running on http://localhost:${port}`);
// });
