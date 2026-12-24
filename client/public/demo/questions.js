// The examples and semantic levels below were reviewed in advance.
// Unlike the full backend, this preview does not classify arbitrary answers.
const question=(topic,prompt,criteria,referenceAnswer,examples)=>({topic,prompt,rubric:{criteria,referenceAnswer},examples});
const example=(label,answer,levels,evidence,reasons,clarity,structure,feedback)=>({label,answer,grade:{status:"attempt",criteria:levels.map((level,index)=>({index,level,evidence:evidence[index],reason:reasons[index]})),clarity,structure,feedback}});
const skip={label:"I don't know",answer:"I don't know.",grade:{status:"non_answer",feedback:"No answer was demonstrated. Try to explain an accurate concept."}};
export const QUESTIONS=[
  question("Databases","What is atomicity in a database transaction? Illustrate with a bank transfer.",
    ["All operations commit together or none do.","A failed transaction rolls back its earlier changes.","Example: debit and credit in a bank transfer must both succeed."],
    "Atomicity makes a transaction all-or-nothing. If the credit to one account fails after a debit, the debit is rolled back; otherwise both changes commit.",
    [
      example("Detailed answer","Atomicity means all operations commit together or none do. If any operation fails, earlier changes roll back. In a bank transfer the debit and credit must both succeed.",[2,2,2],["all operations commit together or none do","earlier changes roll back","the debit and credit must both succeed"],["Accurate definition.","Explains rollback.","Correct practical example."],1,1,"Complete answer with an accurate example."),
      example("Partial answer","Atomicity means all operations commit together or none do.",[2,0,0],["all operations commit together or none do","",""],["Accurate definition.","Rollback not explained.","Missing bank transfer example."],1,1,"Good definition. Explain rollback and give the requested example."),
      example("Incorrect answer","Atomicity means transactions always execute faster using an index.",[0,0,0],["","",""],["Speed does not define atomicity.","No rollback.","No transfer example."],1,1,"Atomicity concerns transaction integrity, not query speed."),
      skip
    ]),
  question("Object-oriented programming","What is encapsulation, and how would a BankAccount demonstrate it?",
    ["Encapsulation combines data and behavior behind a defined interface.","Access to sensitive state is restricted, for example a private balance.","Methods such as deposit or withdraw validate changes to protect invariants."],
    "Encapsulation combines data and behavior in a class; keep a balance private and expose validated deposit and withdraw methods.",
    [
      example("Detailed answer","Encapsulation keeps data and behavior together behind an interface. A BankAccount has a private balance. Validated deposit and withdraw methods prevent invalid updates.",[2,2,2],["data and behavior together behind an interface","private balance","Validated deposit and withdraw methods prevent invalid updates"],["Defines the idea.","Restricts state.","Protects invariants."],1,1,"Clear interface and validation example."),
      example("Partial answer","A BankAccount can make its balance private.",[0,2,0],["","make its balance private",""],["No definition.","Correct restriction.","No validated methods."],1,.5,"Correct private-state example; explain the interface and validation."),
      example("Incorrect answer","Encapsulation is when an object inherits all public data from another class.",[0,0,0],["","",""],["Confuses encapsulation and inheritance.","No private state.","No controlled updates."],1,1,"Review encapsulation separately from inheritance."),
      skip
    ]),
  question("Web engineering","Why should a server validate requests even when the frontend already validates them?",
    ["Clients can bypass or alter frontend validation.","Server validation enforces type, range or business rules on incoming requests.","Validating server-side protects stored data or helps prevent unauthorized actions."],
    "Client validation improves usability but can be bypassed with a direct API request. The server must validate types, ranges and business rules before writing data.",
    [
      example("Detailed answer","Frontend validation can be bypassed by sending a request directly to the API. The server should enforce type and business rules. This prevents invalid records from being stored.",[2,2,2],["Frontend validation can be bypassed","enforce type and business rules","prevents invalid records from being stored"],["Correct trust boundary.","Names rules.","Protects database integrity."],1,1,"Good explanation of a server-side trust boundary."),
      example("Partial answer","Frontend validation can be bypassed.",[2,0,0],["Frontend validation can be bypassed","",""],["Correct trust boundary.","Specific rules missing.","Database consequence not explained."],1,.5,"Give concrete examples of server-side checks."),
      example("Incorrect answer","If a React form validates, the server can trust every request.",[0,0,0],["","",""],["False assumption about client trust.","No server checks.","No data protection."],1,1,"Clients are not trusted; requests can be forged."),
      skip
    ]),
  question("Data structures","When would you use a hash map instead of searching an unsorted list?",
    ["A hash map associates keys with values.","Average lookup is O(1), versus O(n) linear list search.","Example or tradeoff: look up counts by key, with additional memory/collision considerations."],
    "A hash map maps keys to values and typically looks up by key in O(1) average time, versus O(n) scanning an unsorted list. It uses extra space; collisions can affect performance.",
    [
      example("Detailed answer","A hash map maps keys to values. Average lookup is O(1) instead of O(n) list search. I can count values by key, using extra memory.",[2,2,2],["maps keys to values","Average lookup is O(1) instead of O(n) list search","count values by key, using extra memory"],["Correct structure.","Correct comparison.","Practical tradeoff."],1,1,"Complete comparison with an example and tradeoff."),
      example("Partial answer","A hash map maps keys to values and its lookup is fast.",[2,1,0],["maps keys to values","lookup is fast",""],["Correct structure.","Describes speed but no complexity comparison.","No example or tradeoff."],1,.5,"State average complexity and a practical use."),
      example("Incorrect answer","A hash map always keeps every value sorted and lookup takes O(n squared).",[0,0,0],["","",""],["No key mapping.","Incorrect complexity.","No valid tradeoff."],1,1,"Hash maps are not inherently sorted; review average lookup complexity."),
      skip
    ]),
  question("Reliability","How can an API avoid recording a sale twice after a request times out and the client retries?",
    ["Client sends a unique idempotency/request key and reuses it on retry.","Server stores or enforces uniqueness of that key; detects the repeated request.","Return the existing result instead of repeating side effects; atomic database operation avoids races."],
    "Generate a unique request key once per sale, reuse it when retrying, enforce a unique constraint, and atomically store the sale. If the same key arrives again, return the existing sale without changing stock twice.",
    [
      example("Detailed answer","Generate a unique request key for each sale and reuse it on retry. Enforce a unique constraint in the database. Store the sale atomically and return the existing result instead of deducting stock twice.",[2,2,2],["unique request key for each sale and reuse it on retry","Enforce a unique constraint in the database","return the existing result instead of deducting stock twice"],["Correct retry key.","Enforces uniqueness.","Explains safe effect."],1,1,"Accurate description of idempotent writes."),
      example("Partial answer","Give each sale a unique request key and reuse it when retrying.",[2,0,0],["unique request key and reuse it when retrying","",""],["Correct key behavior.","No server uniqueness check.","No duplicate-effect behavior."],1,.5,"Explain the database check and response to duplicates."),
      example("Incorrect answer","When a request times out, always generate a new request key and create another sale.",[0,0,0],["","",""],["New key defeats retry detection.","No unique detection.","Would record duplicate effects."],1,1,"A retry must reuse the same key if the previous result is uncertain."),
      skip
    ])
];
