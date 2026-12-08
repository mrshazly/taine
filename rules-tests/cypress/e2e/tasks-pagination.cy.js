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

  it('keeps medical service table cells on one line and aligns long notes', () => {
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
    cy.get('[data-open-patient="cypress-patient-001"]').click();
    cy.get('[data-tab="services"]').click();
    cy.get('#tabRows tbody tr').should('have.length', 1).within(() => {
      cy.get('td').each($cell => {
        expect(getComputedStyle($cell[0]).whiteSpace).to.equal('nowrap');
      });
      cy.get('.table-clip').should($note => {
        expect($note).to.have.attr('title').that.includes('bending x-rays');
        expect(getComputedStyle($note[0]).textOverflow).to.equal('ellipsis');
      });
    });
    cy.viewport(390, 844);
    cy.get('#tabRows .table-wrap').should($wrap => {
      expect(getComputedStyle($wrap[0]).overflowX).to.equal('auto');
      expect($wrap[0].scrollWidth).to.be.greaterThan($wrap[0].clientWidth);
    });
  });

});
