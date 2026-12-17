describe('Patient update timestamp and activity log', () => {
  let credentials;

  before(() => {
    cy.task('seedE2EData').then(value => { credentials = value; });
  });

  it('persists an edit without replacing the profile and shows the new time and activity after reload', () => {
    const patientId = 'cypress-patient-001';
    cy.task('readE2EPatient', { id: patientId }).then(before => {
      expect(before, 'seeded patient exists').to.not.equal(null);
      const oldUpdatedAt = Date.parse(before.updatedAt);

      cy.visit('/');
      cy.get('#email').type(credentials.email);
      cy.get('#password').type(credentials.password, { log: false });
      cy.get('#loginSubmit').click();
      cy.get('#app', { timeout: 20000 }).should('be.visible');
      cy.get('#nav [data-page="patients"]').click();
      cy.get(`[data-open-patient="${patientId}"]`).click();
      cy.get('#editPatient').click();
      cy.get('#modalForm [name="patientName"]')
        .should('have.value', before.patientName)
        .and('have.attr', 'spellcheck', 'true')
        .and('have.attr', 'lang', 'en');
      cy.get('#modalForm [name="treatmentNotes"]')
        .should('have.prop', 'spellcheck', true)
        .and('have.attr', 'lang', 'en');
      cy.get('#modalForm [name="injuryType"]').clear().type('Updated test injury');
      cy.get('#modalForm button.primary').click();
      cy.get('#toast').should('contain.text', 'Saved successfully');

      cy.task('readE2EPatient', { id: patientId }).then(after => {
        expect(after.patientName, 'existing patient name is preserved').to.equal(before.patientName);
        expect(after.phone, 'existing legacy phone is preserved').to.equal(before.phone);
        expect(after.status, 'existing status is preserved').to.equal(before.status);
        expect(after.legacyReference, 'legacy field not present in the edit form is preserved').to.equal('keep-this-field');
        expect(after.injuryType).to.equal('Updated test injury');
        expect(Date.parse(after.updatedAt), 'updatedAt advances from the original value').to.be.greaterThan(oldUpdatedAt);

        cy.reload();
        cy.get('#app', { timeout: 20000 }).should('be.visible');
        cy.get('#nav [data-page="patients"]').click();
        cy.window().then(win => {
          const expectedUpdated = new Intl.DateTimeFormat('en-US', {
            year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            timeZone: win.Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          }).format(new Date(after.updatedAt));
          cy.get(`[data-open-patient="${patientId}"]`).closest('tr').find('td').eq(4).should('have.text', expectedUpdated);
        });
        cy.get(`[data-open-patient="${patientId}"]`).click();
        cy.get('[data-tab="activity"]').click();
        cy.get('#patientTabContent tbody tr').should('have.length.at.least', 1).first().within(() => {
          cy.contains('Updated');
          cy.contains('Patient');
          cy.contains('injuryType');
        });
      });
    });
  });
});
