// What listyourcar.ca tells the shared signing tool (netlify/functions/sign.mjs).
export const SITE = {
  name: "List Your Car", url: "https://listyourcar.ca", from: "List Your Car <contact@listyourcar.ca>", mail: true,
  kinds: { sale: "Car sale agreement", deposit: "Deposit agreement for a car", testdrive: "Test drive agreement", lend: "Agreement to lend or rent a car" },
};
