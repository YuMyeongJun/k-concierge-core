-- When the customer agreed to the privacy notice on the request form. NULL for requests that did not come through a form.
ALTER TABLE "Request" ADD COLUMN "privacyConsentAt" DATETIME;
