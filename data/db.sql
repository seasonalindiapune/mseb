PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;

Drop Table Employee;
CREATE TABLE Employee (
    cpf_number TEXT PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    pin TEXT NOT NULL,
    phone TEXT NOT NULL,
    dob TEXT NOT NULL,
    joining_date TEXT NOT NULL,
    share_amount REAL NOT NULL,
    working_location TEXT,
    aadhaar_number TEXT,
    aadhaar_copy TEXT,
    pan_number TEXT,
    pan_copy TEXT,
    employee_photo TEXT,
    email_id TEXT
);

DROP TABLE Loan;
CREATE TABLE Loan (
        loan_id INTEGER PRIMARY KEY AUTOINCREMENT,
        cpf_number INTEGER NOT NULL,
        loan_amount REAL NOT NULL,
        roi REAL NOT NULL,
        loan_type TEXT NOT NULL,
        tenure INTEGER NOT NULL,
        application_date TEXT NOT NULL,
        disburstment_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        clossing_date TEXT,
        EMI_amount REAL NOT NULL,
        total_emis INTEGER NOT NULL,
        remaining_emis INTEGER NOT NULL,
        remaining_loan REAL NOT NULL,
        remaining_principal REAL NOT NULL,
        interest_paid REAL NOT NULL,
        cheque_number TEXT NOT NULL,
        cheque_photo TEXT,
        status TEXT NOT NULL,
        FOREIGN KEY (cpf_number) REFERENCES Employee(cpf_number)
    );


DROP TABLE emi_transactions
CREATE TABLE emi_transactions (
    cpf_number INTEGER PRIMARY KEY AUTOINCREMENT,
    loan_id INTEGER NOT NULL,
    emi_date TEXT NOT NULL,
    emi_amount REAL NOT NULL,
    principal_component REAL NOT NULL,
    interest_component REAL NOT NULL,
    remaining_loan REAL NOT NULL,
    remaining_emis INTEGER NOT NULL,
    status TEXT NOT NULL,
    FOREIGN KEY (loan_id) REFERENCES Loan(loan_id)
);
DELETE FROM sqlite_sequence;
INSERT INTO sqlite_sequence VALUES('Employee',1);
INSERT INTO sqlite_sequence VALUES('Loan', 1);
COMMIT;