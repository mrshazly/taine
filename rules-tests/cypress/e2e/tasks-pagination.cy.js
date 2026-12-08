describe('Assigned tasks pagination', () => {
  let credentials;

  before(() => {
    cy.task('seedE2EData').then(value => { credentials = value; });
  });

  it('loads task pages on demand and navigates without duplicates or skipped records', () => {
    cy.visit('/');
    cy.get('#email').type(credentials.email);
    cy.get('#password').type(credentials.password, { log: false });
    cy.get('#loginSubmit').click();

    cy.get('#app', { timeout: 20000 }).should('be.visible');
    cy.get('#nav [data-page="tasks"]').click();
    cy.contains('h1', 'Assigned tasks').should('be.visible');
    cy.get('tbody tr').should('have.length', 50);
    cy.get('tbody tr').first().should('contain.text', 'Pagination Task 001');
    cy.get('tbody tr').last().should('contain.text', 'Pagination Task 050');
    cy.get('#taskPageStatus').should('contain.text', 'Page 1').and('contain.text', '1–50').and('contain.text', 'more available');
    cy.get('#prevTaskPage').should('be.disabled');

    cy.get('#nextTaskPage').should('be.enabled').click();
    cy.get('tbody tr').should('have.length', 5);
    cy.get('tbody tr').first().should('contain.text', 'Pagination Task 051');
    cy.get('tbody tr').last().should('contain.text', 'Pagination Task 055');
    cy.get('#taskPageStatus').should('contain.text', 'Page 2').and('contain.text', '51–55');
    cy.get('#nextTaskPage').should('be.disabled');

    cy.get('#prevTaskPage').click();
    cy.get('tbody tr').should('have.length', 50);
    cy.get('#taskPageStatus').should('contain.text', 'Page 1');
    cy.get('tbody tr').then($rows => {
      const titles = [...$rows].map(row => row.cells[0].innerText.trim());
      expect(new Set(titles).size).to.equal(50);
    });
  });
  it('blocks a duplicate patient instead of creating another record', () => {
    cy.visit('/');
    cy.get('body').then($body => {
      if ($body.find('#email:visible').length) {
        cy.get('#email').type(credentials.email);
        cy.get('#password').type(credentials.password, { log: false });
        cy.get('#loginSubmit').click();
      }
    });
    cy.get('#app', { timeout: 20000 }).should('be.visible');
    cy.get('#nav [data-page="patients"]').click();
    cy.get('.grid.stats .stat').first().find('strong').should('have.text', '2');
    cy.get('#addPatient').click();
    cy.get('[name="patientName"]').should('have.attr', 'spellcheck', 'true').type('Another Patient Name');
    cy.get('[name="phone"]').type('+1-555-0100');
    cy.get('#modalForm button.primary').click();
    cy.get('#toast').should('contain.text', 'A matching patient already exists');
    cy.get('#modalForm').should('exist');
    cy.get('.grid.stats .stat').first().find('strong').should('have.text', '2');
  });

  it('saves one new patient when Save is double-clicked and refreshes immediately', () => {
    cy.visit('/');
    cy.get('body').then($body => {
      if ($body.find('#email:visible').length) {
        cy.get('#email').type(credentials.email);
        cy.get('#password').type(credentials.password, { log: false });
        cy.get('#loginSubmit').click();
      }
    });
    cy.get('#app', { timeout: 20000 }).should('be.visible');
    cy.get('#nav [data-page="patients"]').click();
    cy.get('#addPatient').click();
    cy.get('[name="patientName"]').type('Cypress Fast Save Patient');
    cy.get('#modalForm button.primary').dblclick();
    cy.get('#modalForm').should('not.exist');
    cy.get('#toast').should('contain.text', 'Saved successfully');
    cy.get('.grid.stats .stat').first().find('strong').should('have.text', '3');
    cy.contains('Cypress Fast Save Patient').should('be.visible');
  });


  it('returns to Patients from any page by clicking the brand logo', () => {
    cy.visit('/');
    cy.get('body').then($body => {
      if ($body.find('#email:visible').length) {
        cy.get('#email').type(credentials.email);
        cy.get('#password').type(credentials.password, { log: false });
        cy.get('#loginSubmit').click();
      }
    });
    cy.get('#app', { timeout: 20000 }).should('be.visible');
    cy.get('#nav [data-page=\"doctors\"]').click();
    cy.contains('h1', 'Medical Directory').should('be.visible');
    cy.get('[data-home-nav]').first().click();
    cy.contains('h1', 'Patients').should('be.visible');
  });

  it('adds, displays, and keeps multiple files attached to one Cost record', () => {
    cy.visit('/');
    cy.get('body').then($body => {
      if ($body.find('#email:visible').length) {
        cy.get('#email').type(credentials.email);
        cy.get('#password').type(credentials.password, { log: false });
        cy.get('#loginSubmit').click();
      }
    });
    cy.get('#app', { timeout: 20000 }).should('be.visible');
    cy.get('[data-open-patient]').first().click();
    cy.get('[data-tab=\"costs\"]').click();
    cy.get('#addCost').click();
    cy.get('[name=description]').type('Multiple receipt test');
    cy.get('[name=purpose]').type('Cypress UI attachment verification');
    cy.get('[name=amount]').type('125');
    cy.get('[name=date]').clear().type('2026-12-08');
    cy.get('[name=evidenceFiles]').selectFile([
      { contents: Cypress.Buffer.from('invoice sample'), fileName: 'invoice.pdf', mimeType: 'application/pdf' },
      { contents: Cypress.Buffer.from('transfer image'), fileName: 'transfer.png', mimeType: 'image/png' },
    ], { force: true });
    cy.get('#costEvidenceList .cost-evidence-item').should('have.length', 2);
    cy.get('#costEvidenceList select').first().select('Invoice');
    cy.get('#costEvidenceList select').last().select('Bank transfer');
    cy.get('#modalForm button.primary').click();
    cy.get('#modalForm').should('not.exist');
    cy.contains('Multiple receipt test').parents('tr').within(() => {
      cy.get('details.cost-evidence summary').should('contain.text', '2 files').click();
      cy.contains('invoice.pdf').should('be.visible');
      cy.contains('transfer.png').should('be.visible');
      cy.get('[data-view-file]').should('have.length', 2);
      cy.get('[data-download-file]').should('have.length', 2);
    });
    cy.get('[data-tab=\"activity\"]').click();
    cy.contains('Record activity').should('be.visible');
    cy.contains('Cost').should('be.visible');
    cy.contains('Attachment').should('be.visible');
  });

});
