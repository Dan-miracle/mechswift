# How mechanics join and are judged

1. The mechanic creates an account at `/mechanics` and fills in five steps: workshop, skills, qualifications, two customers, send. Each step is saved.
2. The admin opens the application, calls the customers, sees an ID, visits the workshop and gives a practical test for each skill.
3. The admin marks what they found and verifies the mechanic, sends the application back with a message, or rejects it.

Nobody can be verified without all three checks and at least one skill passed (3 out of 5). Every decision is kept in the `reviews` table.

## The score
| Part | Points | From |
|---|---|---|
| Skill tests | 50 | Average mark of the skills tested |
| Experience | 20 | Years, full marks at 15 |
| Qualifications | 20 | The best one checked: degree 20, diploma or car maker training 18, trade test 15, apprenticeship 12 |
| Customer references | 10 | How happy the two customers were |

Expert is 80 or more, Skilled 60 or more, Verified below that. The numbers are a starting proposal in `lib/config.js`.

What mechanics say about their own level never counts. Car owners see only passed skills and checked qualifications.

## Who gets a request
Mechanics who passed the skill the problem needs, or general repairs. "Best match" sorts by our score (half), customer rating (30%) and distance (20%).

## Privacy
We record that an ID was seen, not its number or a copy. Certificates open only for the mechanic and admins. Customers' phone numbers are seen only by the mechanic and admins; mechanics are asked to tell them we will call.

## Advice for the tests
Write one short task and mark sheet for each skill, so every mechanic gets the same test. Ask a senior mechanic to mark them.
