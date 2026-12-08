# Agent Demo Questions

12 questions based on the HauWorks documents in this directory, covering direct lookups, calculations, and comparisons across sources. Copy any question into the agent and ask it to cite the relevant documents, worksheets, or sections in its answer.

The questions use explicit dates because the operational data is a snapshot as of November 30, 2026. HauWorks is a fictional company created for a RAG demo.

## 1. HR and Leave

1. How far in advance must an employee request 4 consecutive days of PTO? How many working days does the manager have to respond, and when does PTO carried over to the following year expire?
   - Source: [Employee Handbook](hauworks-employee-handbook.pdf), section 5 — Time off.

2. Who was on leave on November 25, 2026, and what type of leave did each person take? For November 23–27, 2026, what was the total number of person-days of leave, and how does that differ from the number of unique employees who took leave?
   - Source: [Leave Records](hauworks-leave-records.xlsx), worksheets `Last week` and `Leave requests`.

3. According to the 2026 leave balances, how many PTO days does Ben Carter have remaining, and how many can he carry over into 2027? On what date will those carried-over days expire if unused?
   - Sources: [Leave Records](hauworks-leave-records.xlsx), worksheet `Balances 2026`; [Employee Handbook](hauworks-employee-handbook.pdf), section 5 — Time off.

## 2. Expenses and Business Travel

4. I am purchasing a work-related course for USD 1,200. Which budget covers it, which approval levels are required, and how soon must I submit the reimbursement claim?
   - Source: [Expense Policy](hauworks-expense-policy.docx), section 1 — General rules, section 2 — Approval limits, and section 6 — Home office and equipment.

5. I am taking a 3-day business trip to Singapore and staying at a hotel for 2 nights. If the hotel charges the nightly cap and I claim the full meals and incidentals allowances for all 3 days, what is the total budget in USD for these items? Do I need individual meal receipts when claiming the meals per diem?
   - Sources: [Travel and Holidays 2026](hauworks-travel-and-holidays-2026.xlsx), worksheets `Hotel caps` and `Per diem`; [Expense Policy](hauworks-expense-policy.docx), section 4 — Travel.

6. What home office setup and internet allowances do fully remote employees receive? Is an office-based employee who works remotely 3 days per week eligible for the home office setup stipend?
   - Sources: [Expense Policy](hauworks-expense-policy.docx), section 6 — Home office and equipment; [Employee Handbook](hauworks-employee-handbook.pdf), section 4 — Remote work.

## 3. IT and Security

7. If I lose my company laptop outside working hours, whom must I notify and within what timeframe? How will the company handle the lost device, when will a replacement be shipped, and under what condition will I avoid being charged for the lost device?
   - Source: [IT and Security Policy](hauworks-it-security-policy.docx), section 4 — Lost or stolen devices.

8. May I use a personal laptop to access customer data or paste that data into a public AI tool? What options does the policy allow for AI use and MFA?
   - Source: [IT and Security Policy](hauworks-it-security-policy.docx), section 1 — Accounts and passwords, section 2 — Devices, and section 7 — Data classification.

## 4. Software Bugs and Git History

9. What was the root cause of the PAY-502 error in HW-231, what changes fixed it, and which release included the fix? What were the checkout failure rates before and after the fix?
   - Source: [Bug Reports](hauworks-bug-reports.docx), HW-231.

10. Which commits on November 29, 2026, were related to HW-231? List each commit hash, author, repository, and change, then compare them with the fix described in the bug report.
    - Sources: [Git History](hauworks-git-history.xlsx), worksheets `Commits` and `Releases`; [Bug Reports](hauworks-bug-reports.docx), HW-231.

11. During November 23–29, 2026, how many commits were made, how many people contributed, and which issues were resolved? Which of those issues had Critical severity?
    - Sources: [Git History](hauworks-git-history.xlsx), worksheet `Weekly summary`; [Bug Reports](hauworks-bug-reports.docx), Weekly engineering reports and the individual issue details.

12. As of the November 30, 2026 snapshot, had the Safari login issue AUTH-401 been resolved? Who owns it, what is its root cause, and what stage of work does the related commit indicate? Distinguish the release expected to include the fix from releases that have already shipped.
    - Sources: [Bug Reports](hauworks-bug-reports.docx), HW-234; [Git History](hauworks-git-history.xlsx), worksheets `Commits` and `Releases`.
