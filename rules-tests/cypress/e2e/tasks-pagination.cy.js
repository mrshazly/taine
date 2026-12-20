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

  it('combines task filters on the current page and keeps pagination available with zero matches', () => {
    cy.visit('/');
    cy.get('body').then($body => {
      if ($body.find('#email:visible').length) {
        cy.get('#email').type(credentials.email);
        cy.get('#password').type(credentials.password, { log: false });
        cy.get('#loginSubmit').click();
      }
    });
    cy.get('#app', { timeout: 20000 }).should('be.visible');
    cy.get('#nav [data-page="tasks"]').click();
    cy.get('#taskSearch').type('Pagination Task 055');
    cy.get('tbody tr').should('not.exist');
    cy.contains('.active-filter-summary', '0 matches on page 1').should('be.visible');
    cy.get('#nextTaskPage').should('be.enabled').click();
    cy.get('tbody tr').should('have.length', 1).and('contain.text', 'Pagination Task 055');
    cy.contains('.active-filter-summary', '1 matches on page 2').should('be.visible');
    cy.get('#taskStatusFilter').select('Required');
    cy.get('#taskAssigneeFilter').select('all');
    cy.get('#clearTaskFilters').click();
    cy.get('tbody tr').should('have.length', 5);
  });

  it('combines patient text and status filters and clears them without changing the total', () => {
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
    cy.get('#patientSearch').type('Pagination Patient 001');
    cy.get('#patientStatusFilter').select('Active');
    cy.get('[data-open-patient]').should('have.length', 1).and('have.attr', 'data-open-patient', 'cypress-patient-001');
    cy.contains('.active-filter-summary', '1 matching patients').should('be.visible');
    cy.get('.grid.stats .stat').first().find('strong').should('have.text', '2');
    cy.get('#clearPatientFilters').click();
    cy.get('[data-open-patient]').should('have.length', 2);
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

  it('separates receipt, Drive Status, request status, and actions with a working Drive Status filter', () => {
    cy.visit('/');
    cy.get('body').then($body => {
      if ($body.find('#email:visible').length) {
        cy.get('#email').type(credentials.email);
        cy.get('#password').type(credentials.password, { log: false });
        cy.get('#loginSubmit').click();
      }
    });
    cy.get('#app', { timeout: 20000 }).should('be.visible');
    cy.get('[data-open-patient="cypress-patient-001"]').click();
    cy.get('[data-tab="costs"]').click();
    cy.get('#costDriveFilter').should('have.value', 'all');
    cy.get('#tabRows thead th').then($headers => {
      const labels = [...$headers].map(header => header.innerText.trim().toLowerCase());
      expect(labels).to.include.members(['payment receipt', 'drive status', 'request status', 'actions']);
      expect(labels.indexOf('payment receipt')).to.be.lessThan(labels.indexOf('drive status'));
      expect(labels.indexOf('drive status')).to.be.lessThan(labels.indexOf('request status'));
      expect(labels.indexOf('request status')).to.be.lessThan(labels.indexOf('actions'));
    });
    cy.contains('#tabRows tbody tr', 'Drive Status Test Yes').within(() => {
      cy.get('td').eq(5).should('not.contain.text', 'Report uploaded to Proton Drive');
      cy.get('td').eq(6).find('.drive-status.yes').should('contain.text', 'Yes');
      cy.get('td').eq(7).should('contain.text', 'Success');
      cy.get('.drive-status.yes').then($driveStatus => {
        const driveStyle = getComputedStyle($driveStatus[0]);
        cy.get('.pill').then($greenStatus => {
          const greenStyle = getComputedStyle($greenStatus[0]);
          ['backgroundColor', 'color', 'borderRadius', 'padding', 'fontSize', 'fontWeight'].forEach(property => {
            expect(greenStyle[property], `matching ${property}`).to.equal(driveStyle[property]);
          });
        });
      });
      cy.get('[data-edit-cost]').should('have.attr', 'title', 'Edit cost record');
      cy.get('[data-delete-cost]').should('have.attr', 'title', 'Delete cost record');
    });
    cy.get('#costDriveFilter').select('yes');
    cy.get('#tabRows tbody tr').should('have.length', 1).and('contain.text', 'Drive Status Test Yes').and('not.contain.text', 'Drive Status Test No');
    cy.get('#tabRows .drive-status.yes').should('be.visible');
    cy.get('#costDriveFilter').select('no');
    cy.get('#tabRows tbody tr').should('have.length', 1).and('contain.text', 'Drive Status Test No').and('not.contain.text', 'Drive Status Test Yes');
    cy.get('#tabRows .drive-status.no').should('be.visible');
    cy.get('#costDriveFilter').select('all');
    cy.get('#tabRows tbody tr').should('have.length.at.least', 2);
    cy.get('#costSearch').type('Drive Status Test Yes');
    cy.get('#costDriveFilter').select('yes');
    cy.get('#costRequestFilter').select('success');
    cy.get('#costDateFrom').type('2026-12-01');
    cy.get('#costDateTo').type('2026-12-31');
    cy.get('#tabRows tbody tr').should('have.length', 1).and('contain.text', 'Drive Status Test Yes');
    cy.contains('.active-filter-summary', '1 matching costs').should('be.visible');
    cy.get('#clearCostFilters').click();
    cy.get('#costSearch').should('have.value', '');
    cy.get('#tabRows tbody tr').should('have.length.at.least', 2);
  });

  it('stacks filter controls into a viewport-safe mobile layout', () => {
    cy.viewport(390, 844);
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
    cy.get('.filter-toolbar').should('have.css', 'display', 'grid');
    cy.get('#patientSearch').should('be.visible').then($input => {
      expect($input[0].getBoundingClientRect().right).to.be.at.most(390);
    });
    cy.get('#patientStatusFilter').should('be.visible');
  });

});
