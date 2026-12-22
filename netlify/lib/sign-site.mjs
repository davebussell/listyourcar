// What listyourcar.ca tells the shared signing tool (netlify/functions/sign.mjs).
export const SITE = {
  name: "List Your Car", url: "https://listyourcar.ca", from: "List Your Car <contact@listyourcar.ca>", mail: true,
  need: { sale: ["Seller", "Buyer"], deposit: ["Seller", "Buyer"], testdrive: ["Owner", "Driver"], lend: ["Owner", "Driver"] },
  roles: { sale: ["Seller", "Buyer"], deposit: ["Seller", "Buyer"], testdrive: ["Owner", "Driver"], lend: ["Owner", "Driver"] },
  kinds: { sale: "Car sale agreement", deposit: "Deposit agreement for a car", testdrive: "Test drive agreement", lend: "Agreement to lend or rent a car" },
};
