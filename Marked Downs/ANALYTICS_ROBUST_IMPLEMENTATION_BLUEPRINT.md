# Database Manager — Robust Analytics Implementation Blueprint

**Project:** Butuan City PWD Federation Database / Database Manager  
**Feature:** Analytics Tab  
**Technology:** FastAPI + Python + SQLite + HTML/CSS/JavaScript + PyWebView  
**Baseline:** Visual Cleanup frontend merged with Analytics Chunk 4  
**Document status:** Planning / implementation blueprint; implementation beyond the completed remediation work is intentionally deferred  
**Audience:** Human developers, AI coding agents, code reviewers, and future maintainers

---

## 1. Purpose

This document defines how the Analytics Tab should be implemented and completed after the foundational remediation work already performed in Analytics Chunks 1–4.

The goal is not merely to make charts display numbers. The goal is to make every reported number:

1. **Data-valid** — the intended records were selected.
2. **Mathematically valid** — aggregation and denominators are correct.
3. **Semantically valid** — labels explain what the number actually represents.
4. **Reproducible** — another developer or test can independently arrive at the same result.
5. **Auditable** — it is possible to understand the source population, filters, exclusions, and unit of analysis.
6. **Accessible** — the same meaning is understandable to keyboard and NVDA users without depending on visual charts.
7. **Maintainable** — calculation rules live in appropriate backend structures instead of being rediscovered in frontend JavaScript.

This document should be treated as the implementation contract for future Analytics work.

---

## 2. Current Baseline and What Has Already Been Remediated

The current working baseline contains the visual frontend cleanup plus Analytics Chunks 1–4.

### 2.1 Existing project architecture

The application is a local desktop-style web application:

- `launcher.py` starts the application.
- FastAPI provides the API.
- SQLite stores member, program, session, and attendance data.
- PyWebView hosts the web interface.
- `web/index.html` provides the application shell.
- `web/views/analytics.html` provides the Analytics screen.
- `web/js/controllers/analytics.js` controls Analytics UI behavior.
- `api/routes_analytics.py` provides Analytics API endpoints.
- `api/analytics_calculations.py` contains the explicit Analytics metric/calculation contract introduced during remediation.
- `api/analytics_validation.py` contains reproducible database validation logic introduced during remediation.
- `database.py` provides the primary data access layer.
- `audit_manager.py` manages audit activity separately.

### 2.2 Baseline database findings

The supplied database currently reconciles to these values:

| Measure | Current value | Meaning |
|---|---:|---|
| Total member records | 1,022 | All member records present in the database |
| Active members | 781 | Current operational population under the present status rule |
| Inactive members | 236 | Existing legacy/non-active status records |
| Deceased members | 5 | Explicit current status |
| Transferred Residence | 0 | No records with this current status in the supplied database |
| Total attendance transactions | 1,029 | All attendance rows, including voided-session activity |
| Valid service transactions | 964 | Transactions associated with non-voided sessions |
| Voided-session transactions | 65 | Transactions associated with voided sessions |
| Unique people with valid service history | 660 | People represented by at least one valid service transaction |
| Active people with valid service history | 542 | Current Active members who have valid service history |
| Inactive people with valid service history | 118 | Historical service recipients who are currently Inactive |
| Active members with no recorded skill | 8 | Legitimate `No Skills Recorded` analytical category |

These values are baseline validation facts for the supplied database. They should not be hard-coded into production Analytics logic. Tests may use them as expected values for the baseline database fixture.

### 2.3 Completed Analytics semantics

The current backend now has an explicit metric contract rather than requiring the frontend to infer statistical meaning from chart type.

The metric contract can carry:

- unit of analysis;
- population definition;
- numerator label;
- denominator;
- denominator label;
- population label;
- overlap semantics;
- percentage definition;
- statistical-uncertainty applicability;
- filter semantics.

The service source also excludes attendance belonging to voided sessions from normal service analytics.

Multi-valued attributes use complete-token matching rather than substring matching.

The existing Analytics tests cover the above behavior, including the current database reconciliation.

### 2.4 Resource cleanup already completed

The previously observed `ResourceWarning` was traced to test/validation connection handling rather than a confirmed leak in the main production Analytics query path.

Those test/validation connection usages were corrected so the Analytics test suite can run with:

```text
-W error::ResourceWarning
```

without unclosed-SQLite-connection warnings.

Do not reopen or broaden this cleanup unless a new, reproducible resource leak is found.

---

## 3. Non-Negotiable Design Principles

### 3.1 Backend owns statistical meaning

The backend must determine what a metric means.

The frontend must present that meaning.

The frontend must not derive a denominator merely because a chart happens to be an overlap chart or a regular chart.

### 3.2 A count is not self-explanatory

Every important number must be interpretable through:

- population;
- unit of analysis;
- filter context;
- numerator meaning;
- denominator meaning;
- overlap behavior where applicable.

### 3.3 Current status is not historical erasure

A member becoming Inactive, Deceased, or Transferred later does not invalidate legitimate historical service activity.

### 3.4 Void is a reporting state, not deletion

Voided sessions must be excluded from normal service statistics but retained as historical/audit information.

### 3.5 Multi-select attributes can overlap

Disability and Skill may contain more than one value for the same person. Their category totals may therefore exceed the number of people.

### 3.6 No Skills Recorded is a category, not automatically an error

An empty skill field can be analytically meaningful and must not be silently removed.

### 3.7 No destructive migrations in this implementation phase

Do not delete, rewrite, or bulk-reclassify historical member records merely to simplify Analytics.

Member-status normalization is a separate controlled task unless explicitly authorized.

### 3.8 Accessibility is part of correctness

A chart that is statistically correct but whose meaning cannot be understood through NVDA is incomplete.

---

## 4. Analytical Vocabulary

Use the following vocabulary consistently throughout the backend, API metadata, UI labels, documentation, and tests.

### 4.1 Population

A **population** is the set of records eligible to participate in a particular analytic question after the applicable scope and filters have been applied.

### 4.2 Current operational member population

The current working interpretation is:

> Member records whose `membership_status` is `Active`, narrowed by the selected member-level filters.

Preferred UI label:

> **Active Member Population**

Do not call this `Everyone` or `Everyone in the Database`.

This interpretation remains subject to eventual approval if the application's business owner wants a different operational definition.

### 4.3 Historical registered population

The complete population of registered member records, including historical/non-current statuses.

This should eventually be a distinct analytical perspective if the application needs historical registry reporting.

It must not be silently substituted for the current operational population.

### 4.4 Service population

The set of legitimate service/activity transactions and the unique people represented by those transactions.

Service analytics must not be constrained to currently Active members merely because current member analytics are Active-only.

### 4.5 Unique person

A member identity counts once in a person-based metric, regardless of:

- number of services;
- number of program sessions;
- number of selected attributes;
- number of historical activities.

### 4.6 Service transaction

A legitimate attendance/service occurrence associated with a non-voided service/program session.

Each qualifying occurrence counts once.

### 4.7 Attribute assignment

For multi-valued fields such as Skill or Disability, each selected attribute may count as one category assignment while the person still counts only once in the unique-person denominator.

---

## 5. Required Analytical Perspectives

The Analytics architecture should support distinct perspectives rather than forcing one universal population definition.

### 5.1 Current Member Perspective

Default member-oriented analytics view.

Population:

- `membership_status = Active`

Unit:

- unique person

Examples:

- Active members by Barangay
- Active members by Sex
- Active members by Age Segment
- Active members by Civil Status
- Active members by Education
- Active members by Voter Status
- Active members by Disability
- Active members by Skill

### 5.2 Historical Registered Perspective

Future or optional perspective for registry/history reporting.

Population:

- all relevant registered member records, including historical statuses

Unit:

- unique person

This perspective should not be implemented by merely removing the Active filter from one existing query unless the desired business definition has been confirmed.

### 5.3 Service Perspective

Population:

- legitimate service transactions from non-voided sessions

Unit depends on the specific metric:

- unique person for People Served;
- valid service transaction for Service Transactions.

Current member status must not exclude historical service recipients.

---

## 6. Unit-of-Analysis Matrix

| Analytical result | Unit | Can categories overlap? | Normal denominator |
|---|---|---:|---|
| People | Unique person | No | Defined filtered population |
| Barangay | Unique person | No | Active Member Population after filters |
| Sex | Unique person | No | Active Member Population after filters |
| Age group | Unique person | No | Active Member Population after filters |
| Civil status | Unique person | No | Active Member Population after filters |
| Education | Unique person | Normally no | Active Member Population after filters |
| Voter status | Unique person | No | Active Member Population after filters |
| Disability | Unique person with attribute | Yes | Active Member Population after filters |
| Skill | Unique person with attribute | Yes | Active Member Population after filters |
| People Served | Unique person | No | Unique people in the filtered service set, where applicable |
| Service Transactions | Valid service transaction | Yes across people | Valid service transactions in filtered service set |

This matrix is a semantic contract. Changing one of these definitions requires corresponding changes to tests and documentation.

---

## 7. Filter Model

Filters must be applied before grouping/pivoting unless a filter is explicitly defined as a post-aggregation operation.

### 7.1 Member filters

The existing Analytics system includes filters such as:

- Sex
- Disability
- Skill
- Include Unrecorded Skills
- Age Segment
- Voter Status
- Civil Status
- Barangay
- and other existing controls as supported by the current view

The final implementation should document the scope of every filter.

### 7.2 Service filters

Service mode may use:

- Program
- Time Period
- Sex
- Disability
- Skill
- Age Segment
- Voter Status where applicable
- Civil Status where applicable
- Barangay
- program/service-related dimensions

A service filter must operate on the service population without accidentally converting service Analytics into current-member-only Analytics.

### 7.3 Filter composition

Filters should normally be combined with logical AND semantics:

> include a record only when it satisfies every selected filter.

Within a multi-valued field, selecting a specific attribute means:

> the person has that complete attribute token.

Example:

`skills = "Welding, Carpentry"`

Selecting `Welding` matches.

Selecting `Carpentry` matches.

Selecting `Weld` does not match merely because it is a substring.

### 7.4 Empty/no-selection values

Values such as `All`, `All Ages`, `All Sexes`, `All Skills`, etc. represent no restriction for that filter.

Do not treat `All` as a literal database value.

---

## 8. Skill and Unrecorded-Skill Semantics

This area deserves special treatment because an ambiguous filter can create apparently plausible but semantically incorrect results.

### 8.1 No Skills Recorded

A person is `No Skills Recorded` when the stored skill value is null, empty, or whitespace after normalization.

This is a valid analytical category.

### 8.2 Selected skill without inclusion of unrecorded skills

Question represented:

> Among people with the selected skill, what categories are present?

A person with no recorded skill is excluded from this filtered population.

### 8.3 Selected skill with inclusion of unrecorded skills

Question represented:

> Among people with the selected skill OR no recorded skill, what categories are present?

The unrecorded group must remain visibly identifiable as `No Skills Recorded` when the pivot itself is Skill.

The UI must not imply that a person with no recorded skill actually has the selected skill.

### 8.4 Any skill / no skill

These are two different questions:

- How many people have at least one recorded skill?
- How many people have no recorded skill?

They should not be merged into an ambiguous label such as `Skill Status` without explanation.

---

## 9. Multi-Select Disability and Skill Rules

### 9.1 Storage

Existing comma-separated storage can continue to be used for the current remediation unless a separate database normalization project is approved.

### 9.2 Parsing

Values should be normalized by:

1. treating null as no values;
2. converting to string where necessary;
3. splitting on commas;
4. trimming whitespace;
5. discarding empty tokens.

Do not alter the stored canonical label merely as a side effect of Analytics parsing.

### 9.3 Matching

Use complete token matching.

Bad:

```text
"Weld" in "Welding, Carpentry"
```

Good:

```text
"Welding" in ["Welding", "Carpentry"]
```

### 9.4 Counting

For a multi-select pivot:

- each person may contribute to multiple categories;
- each category count represents people possessing the category;
- the person is still one unique person in the denominator.

### 9.5 Expected interpretation

Example:

> Visual Impairment — 276 people — 35.3% of Active Member Population

This is valid even if the sum of Disability category percentages exceeds 100%.

The UI must explicitly state that categories may overlap.

---

## 10. Percentage Rules

Every percentage must have a defined denominator in backend metadata.

### 10.1 Ordinary person categories

Example:

> Female — 327 people — 41.9% of Active Member Population

Formula:

```text
percentage = category_people / filtered_people * 100
```

### 10.2 Multi-select person categories

Example:

> Visual Impairment — 276 people — 35.3% of Active Member Population

Formula:

```text
percentage = people_with_attribute / filtered_people * 100
```

This is a percentage of people, not a percentage of attribute assignments.

### 10.3 Service transactions

Example:

> Medical Assistance — 182 service transactions — 18.9% of valid service transactions

Formula:

```text
percentage = category_transactions / valid_service_transactions * 100
```

### 10.4 People served

A person-based service percentage, where specifically required, must use people served as its denominator.

Example:

> Barangay A — 58 people served — 32.2% of people served

This should never be calculated from service-transaction counts unless the metric explicitly says it is transaction-based.

### 10.5 Never infer denominator from chart type

The frontend must never contain logic equivalent to:

```javascript
const denominator = meta.is_overlap_view
    ? meta.total_observations
    : meta.total_people;
```

That approach is prohibited because the same chart technology may display multiple kinds of metrics.

Instead:

```javascript
const denominator = meta.metric.denominator;
```

and the UI should read the corresponding `denominator_label` and `percentage_definition`.

---

## 11. Service Analytics Rules

### 11.1 Valid service activity

A service transaction is valid for normal service statistics when it belongs to a non-voided session and otherwise meets the application's existing validity conditions.

### 11.2 Voided sessions

Attendance associated with a `voided = 1` session:

- must not enter normal service statistics;
- must remain in the underlying database;
- must remain available to audit/history mechanisms.

### 11.3 Historical status

If a member was historically served and later became Inactive, Deceased, or Transferred:

- historical service transactions remain valid unless the service record itself was invalidated;
- current member status must not erase history.

### 11.4 People Served

Definition:

> Number of unique member identities represented by at least one valid service transaction in the selected service scope.

### 11.5 Service Transactions

Definition:

> Number of legitimate service/attendance occurrences represented in the selected service scope.

### 11.6 Average transactions per person

Definition:

```text
valid service transactions / unique people served
```

This is a descriptive average.

It is **not** a percentage.

Do not add a percent sign.

### 11.7 Program/session duplication

A single person attending multiple sessions may contribute:

- one to People Served;
- multiple to Service Transactions.

This difference must be preserved.

---

## 12. Current Member Status Semantics

### 12.1 Present limitation

The supplied data contain legacy `Inactive` records alongside explicit `Deceased` and `Transferred Residence` status concepts.

The existing 781-member operational population is mathematically reproducible under the current Active-only rule.

### 12.2 Important non-decision

Do not automatically reinterpret `Inactive` as:

- Deceased;
- Transferred;
- Withdrawn;
- Non-participating;
- Deleted.

The meaning of legacy Inactive records requires a business/data decision.

### 12.3 Current safe rule

For current operational Analytics:

```text
membership_status = Active
```

For historical service Analytics:

```text
do not exclude solely because current membership_status is not Active
```

### 12.4 Future status normalization

A future migration may define a canonical model such as:

- Active
- Deceased
- Transferred
- Withdrawn/Non-participating, if approved
- Other explicitly defined states

That future work must include:

- migration mapping;
- historical record review;
- downstream query review;
- reporting impact review;
- test cases;
- explicit approval.

It is outside the scope of the current Analytics implementation blueprint unless separately authorized.

---

## 13. Historical Status and Status Dates

The current member model does not provide a structured status-effective date suitable for all longitudinal questions.

Examples of future questions that cannot be answered reliably without status dates include:

- How many people were Active on 31 December of a given year?
- How many members transferred during 2025?
- Was a person Active when a service occurred?

A future `status_effective_date` or comparable historical status model may be appropriate.

Do not add such a field during the present Analytics frontend implementation unless separately approved.

---

## 14. Metric Response Contract

The backend Analytics response should evolve toward a stable structure similar to the following conceptual contract.

```json
{
  "results": [
    {
      "label": "Female",
      "count": 327,
      "percentage": 41.9
    }
  ],
  "metadata": {
    "population_label": "Active Member Population",
    "metric": {
      "unit_of_analysis": "unique_person",
      "population_definition": "Current operational member population: Active members, narrowed by selected filters.",
      "numerator_label": "People",
      "denominator": 781,
      "denominator_label": "Active Member Population",
      "overlap_allowed": false,
      "percentage_definition": "Percentage of filtered people in this category",
      "statistical_uncertainty": {
        "applicable": false,
        "method": null,
        "reason": "Complete observed administrative records; not a sample estimate."
      }
    },
    "reconciliation": {
      "status": "valid",
      "method": "non_overlapping_people_pivot"
    },
    "filter_semantics": {
      "...": "..."
    }
  }
}
```

The exact schema may be refined during implementation, but the following concepts must remain explicit:

- unit;
- population;
- numerator;
- denominator;
- overlap;
- percentage definition;
- validation/reconciliation state where appropriate.

### 14.1 Backward compatibility

Temporary compatibility fields such as:

- `total_people`;
- `total_observations`;
- `is_overlap_view`;
- `excluded`

may remain while the frontend is being migrated.

However, new frontend code must stop using them as the source of statistical meaning where the explicit `metric` contract exists.

### 14.2 API stability

Do not change unrelated API routes or response structures unless required for Analytics integration.

---

## 15. Reconciliation and Validation Model

The Analytics system should expose or internally maintain a clear distinction between **statistical validity** and **data-quality/reconciliation checks**.

### 15.1 Non-overlapping person pivot

Expected rule:

```text
sum(category_counts) = unique_people_in_filtered_population
```

Examples:

- Sex
- Age group
- Barangay
- Civil status
- Voter status
- Education where categories are mutually exclusive

### 15.2 Multi-select pivot

Expected rule:

```text
sum(category_assignments) >= unique_people
```

The exact relationship depends on missing/unrecorded categories, but the sum is not expected to equal the number of people.

Validation should therefore check:

- denominator is unique people;
- overlap flag is true;
- percentage definition says “percentage of filtered people”; 
- no false claim of partitioning is displayed.

### 15.3 Service transaction pivot

Expected rule depends on whether the chosen categories partition the valid transaction set.

For standard service-category grouping:

```text
sum(service_category_counts) = valid_service_transactions
```

provided every valid transaction belongs to exactly one displayed service category.

If that condition is not true, the metric metadata must say so rather than falsely marking reconciliation as complete.

### 15.4 People served

For mutually exclusive person-based service groupings:

```text
sum(category_people) = unique_people_served
```

Again, this applies only when the grouping is actually mutually exclusive.

### 15.5 Current database baseline

The validation suite should continue to verify the supplied baseline:

```text
1022 total members
781 Active members
1029 total attendance transactions
964 valid service transactions
65 voided-session transactions
660 unique people with valid service history
542 Active people with valid service history
118 Inactive people with valid service history
8 Active people with no recorded skill
```

These values are validation fixtures, not application constants.

---

## 16. Replace the Current “Math Valid” Concept

The current visual indicator checks whether filtered people plus excluded people reconcile to the database total.

That is useful, but the label `Math Valid` implies much more than it actually verifies.

### 16.1 Recommended replacement

Use a concept closer to:

> **Reconciled**

or:

> **Population Reconciled**

where a genuine reconciliation check was performed.

### 16.2 For multi-select pivots

Do not show a partition-style success message such as `Math Valid`.

Instead provide:

> **Categories may overlap**

and separately indicate the population size and denominator.

### 16.3 For service transactions

A service result should be marked reconciled only when the grouping has been independently checked against the valid transaction set.

### 16.4 Accessibility requirement

The status must be understandable through text, not color alone.

Example:

> Reconciled: 781 Active members in the filtered population.

---

## 17. Margin of Error and Statistical Uncertainty

### 17.1 Current recommendation

The current Analytics data are administrative records rather than a sample survey.

A conventional sampling margin of error should therefore **not be displayed as though these complete observed counts were estimates from a random sample**.

The calculation layer already marks sampling-style statistical uncertainty as not applicable.

### 17.2 Frontend migration strategy

Do not immediately delete every UI element related to margin of error merely because the calculation has been corrected.

Instead, perform frontend reconnection in two stages:

**Stage A:** Make the UI consume the backend metric contract and stop presenting the current sampling-style MOE as a valid statistic.

**Stage B:** Decide whether the visual/card currently occupied by MOE should become:

- Data Quality;
- Reconciliation Status;
- Population Coverage;
- Records Included;
- or another useful administrative indicator.

The exact replacement should be selected after reviewing the cleaned-up UI.

### 17.3 Future inferential analytics

If a future feature uses survey/sample data, it must define:

- sampling design;
- sample size;
- estimator;
- confidence level;
- finite population correction if appropriate;
- weighting;
- variance method.

That is a separate statistical implementation and must not reuse a generic administrative-count MOE formula.

---

## 18. Frontend Reconnection Strategy

The latest visual cleanup is now the frontend baseline.

The Analytics controller should be refactored carefully rather than replaced wholesale.

### 18.1 Current frontend facts

The current Analytics view contains:

- filter controls;
- subject selection;
- pivot selection;
- Generate Report action;
- Reset Filters action;
- results region;
- summary/stat cards;
- chart area;
- table view;
- chart orientation toggle;
- drill-down dialog;
- drill-down search;
- Member 360 navigation;
- live status messaging.

The current cleaned-up Analytics HTML retains the existing element IDs used by the Analytics controller.

### 18.2 Required frontend principle

Do not rebuild the entire Analytics screen unless implementation evidence shows the current structure cannot support the corrected metric contract.

Prefer adapting existing containers and controls.

### 18.3 Recommended information hierarchy

The Analytics result area should communicate, in this order:

1. **What population is being analyzed?**
2. **How many records/people are in that population?**
3. **What exactly is being counted?**
4. **What is the denominator?**
5. **What category is being displayed?**
6. **Can categories overlap?**
7. **Is the result reconciled?**
8. **How can the user drill into the records?**

The chart is a presentation of this information, not the primary source of meaning.

---

## 19. Recommended Analytics Result Header

A result state should communicate something conceptually similar to:

> **Active Member Population**  
> 781 people in the filtered population  
> **View: Disability Type**  
> Percentages are the percentage of filtered people. Categories may overlap.

For service transactions:

> **Valid Service Transactions**  
> 964 valid transactions in the filtered service set  
> **View: Service Category**  
> Percentages are the percentage of valid service transactions.

For People Served:

> **People Served**  
> 660 unique people in the filtered service set  
> Each person is counted once.

Exact visual wording can be polished later, but the semantic structure must remain.

---

## 20. Chart and Table Requirements

Charts and tables must display the same underlying values and definitions.

### 20.1 Chart labels

A bar or point should expose at least:

- category name;
- count;
- percentage;
- denominator context where useful.

Example accessible label:

> `Visual Impairment, 276 people, 35.3 percent of Active Member Population.`

### 20.2 Table mode

The table should contain explicit columns appropriate to the metric, such as:

| Category | Count | Percentage | Denominator |
|---|---:|---:|---|
| Visual Impairment | 276 | 35.3% | Active Member Population (781) |

For service transactions:

| Service Category | Transactions | Percentage | Denominator |
|---|---:|---:|---|
| Medical Assistance | 182 | 18.9% | Valid Service Transactions (964) |

### 20.3 Overlap disclosure

For Disability and Skill:

> `Categories may overlap. Percentages are calculated using the filtered people as the denominator and may total more than 100%.`

This statement should be visible and available to screen readers.

### 20.4 Drill-down consistency

Clicking/activating a category should return records that actually satisfy:

- the global filters;
- the selected pivot category;
- the same token-matching rules;
- the same status scope;
- the same void rules for service mode.

A displayed bar and its drill-down must be generated from the same semantic conditions.

---

## 21. NVDA and Keyboard Accessibility Requirements

The application is intended to be usable by blind and keyboard-only users.

### 21.1 Filters

Each filter must have:

- accessible name;
- correct form semantics;
- predictable tab order;
- state exposed to NVDA;
- no mouse-only behavior.

### 21.2 Generate Report

When Generate Report is activated:

1. button becomes unavailable while loading;
2. the application provides a loading state in an accessible way;
3. results update;
4. the Results heading/status is announced;
5. focus moves only when the existing workflow intentionally requires it;
6. the screen reader can understand the resulting population and metric definition.

Avoid announcing only:

> “Report loaded.”

Prefer a semantic announcement such as:

> “Analytics results updated. Active Member Population: 781 people. Disability Type view. Categories may overlap.”

### 21.3 Results

NVDA should be able to reach:

- population summary;
- metric explanation;
- chart/table controls;
- chart values or equivalent table representation;
- reconciliation status;
- drill-down controls.

### 21.4 Chart accessibility

Because visual bar heights are not meaningful to a blind user, every category must have equivalent textual information.

Do not rely solely on:

- color;
- bar size;
- tooltip;
- icon.

### 21.5 Drill-down

The existing keyboard model should be preserved unless a better accessible implementation is clearly needed.

Current behavior includes:

- keyboard activation of drill-down items;
- roving tabindex behavior;
- Enter/Space activation;
- context-menu/Shift+F10 activation support;
- focus restoration to the originating drill-down item when Member 360 closes.

These behaviors should not be removed during Analytics redesign.

### 21.6 Dynamic content

Important dynamic values should use appropriate live-region behavior without flooding NVDA with excessive announcements.

One coherent summary announcement is preferable to separately announcing every DOM update.

---

## 22. Empty States and Error States

### 22.1 No matching records

This is a valid result, not necessarily an application error.

Preferred wording:

> **No people match the current filters.**

or, in service mode:

> **No valid service transactions match the current filters.**

### 22.2 Backend failure

A network/backend/database failure is different from an empty result.

Use a clear error state:

> **Unable to generate this report. Please check the application connection and try again.**

Do not tell the user that there are no records when the real problem is an API/database failure.

### 22.3 NVDA behavior

The distinction between empty and error states must be announced through accessible status text.

---

## 23. Population Terminology

Avoid ambiguous terminology:

- `Everyone`
- `Everyone in the Database`
- `Total Population` without a definition
- `Records` when the unit is actually people
- `Observations` when the displayed value represents service transactions

Prefer precise terms:

- `Active Member Population`
- `Historical Registered Population`
- `People Served`
- `Valid Service Transactions`
- `Attribute Assignments` when assignments really are being counted

The application may retain internal variable names such as `subject = Everyone` temporarily for compatibility, but the visible user-facing terminology should be corrected during frontend reconnection.

---

## 24. Recommended Backend Architecture

The calculation flow should remain layered.

```text
SQLite database
    |
    v
Database access layer
    |
    v
Scope builder
    |
    v
Filter engine
    |
    v
Unit-of-analysis selection
    |
    v
Aggregation/calculation layer
    |
    v
Metric contract + validation metadata
    |
    v
API response
    |
    v
Frontend presenter
    |
    +--> chart
    +--> table
    +--> accessible summary
    +--> drill-down
```

### 24.1 Database access layer

Responsible for retrieving records.

Should not decide UI wording.

Should not perform presentation-specific percentage calculations unless the query itself genuinely requires aggregation.

### 24.2 Scope builder

Responsible for establishing the base population.

Examples:

- Active member population;
- valid service transaction population;
- historical registered population if enabled.

### 24.3 Filter engine

Responsible for applying user-selected filters.

### 24.4 Unit-of-analysis selection

Responsible for determining whether the requested metric counts:

- unique people;
- service transactions;
- attribute assignments.

### 24.5 Calculation layer

Responsible for:

- aggregation;
- denominator selection;
- percentage calculation;
- overlap semantics;
- metric definitions.

### 24.6 Validation layer

Responsible for independent reconciliation and data-quality checks.

### 24.7 API layer

Responsible for packaging calculation results and metadata for the frontend.

### 24.8 Frontend

Responsible for presentation, interaction, accessibility, and drill-down.

It must not reinvent the metric model.

---

## 25. Drill-Down Integrity

Drill-down is part of Analytics correctness.

A user may see:

> Visual Impairment — 276 people

and activate it.

The drill-down result must correspond to those same 276 people under the same filter definition.

### 25.1 Required consistency

The drill-down must reuse or reproduce exactly:

- status scope;
- multi-select token matching;
- skill inclusion semantics;
- barangay filtering;
- age filtering;
- service void exclusion;
- time-period rules;
- program filtering.

### 25.2 Duplicate records

A person's appearance in a people-based drill-down must be unique.

If a service transaction drill-down intentionally shows individual transactions, the UI must say so.

### 25.3 Focus

When Member 360 closes after being opened from an Analytics drill-down:

- restore focus to the originating drill-down item when possible;
- preserve keyboard context;
- announce context only where necessary.

---

## 26. Time and Date Handling

Time filtering needs explicit definitions.

Current service controls include concepts such as:

- All Time;
- This Year;
- Last Year;
- specific year values.

### 26.1 Required behavior

A service transaction should be filtered using its service/session date.

A member's current demographic data should not accidentally be filtered by service date unless that is explicitly the intended question.

### 26.2 Future historical analysis

More advanced “population as of date” calculations should not be claimed until status-effective dates exist or a valid historical status model is established.

---

## 27. Data Quality Indicators

After the core statistical model is stable, the result area may expose administrative data-quality indicators such as:

- records included;
- missing skill values;
- unspecified demographic values;
- reconciliation status;
- excluded records by rule;
- valid versus voided service counts.

These should be clearly distinguished from statistical confidence measures.

For example:

> Data quality: 8 Active members have no recorded skill.

is very different from:

> Margin of error: ±3.4%

The first describes the observed administrative data. The second implies inferential statistics.

---

## 28. Export Considerations

If Analytics gains an export function, exports must preserve metric semantics.

An export should include enough information to identify:

- report subject/population;
- filter settings;
- pivot;
- unit of analysis;
- denominator;
- category count;
- percentage definition;
- overlap status;
- report generation date/time;
- data source or database scope where appropriate.

A spreadsheet containing only category counts without denominator context is not considered a complete Analytics export.

Do not silently change the meaning of existing Excel exports while implementing this blueprint unless explicitly requested.

---

## 29. Security and Privacy

The member system contains personal information and service history.

Analytics implementation must:

- avoid logging member personal data unnecessarily;
- avoid exposing full member records in ordinary metric responses;
- keep drill-down access subject to existing application authorization;
- avoid writing personally identifying data into debug logs;
- avoid copying real member data into test fixtures when synthetic data can be used;
- preserve existing authentication/authorization checks.

Analytics correctness must never be achieved by bypassing access control.

---

## 30. Testing Strategy

The final Analytics implementation should have multiple levels of tests.

### 30.1 Pure calculation tests

Test calculations without the database where possible.

Examples:

- denominator selection;
- percentage rounding;
- zero denominator;
- overlap metadata;
- token parsing;
- average transactions per person.

### 30.2 Database reconciliation tests

Run against the supplied database and validate the known baseline.

### 30.3 Endpoint tests

Call the FastAPI Analytics endpoints and verify:

- response structure;
- metric metadata;
- filters;
- percentages;
- void exclusion;
- service summary.

### 30.4 Drill-down tests

For selected categories, verify that drill-down records correspond to the category count and filter semantics.

### 30.5 Regression tests

Verify that unrelated tabs remain functional.

At minimum, after Analytics changes, check that:

- Registration still loads;
- Records still loads;
- Programs still loads;
- Settings still loads;
- navigation remains accessible.

### 30.6 Accessibility regression tests

Code-level checks should include:

- meaningful labels;
- keyboard reachable controls;
- focus order;
- live regions;
- dialog semantics;
- no critical information conveyed by color only.

Actual NVDA behavior still requires hands-on testing by a screen-reader user.

Do not claim NVDA verification merely because HTML contains ARIA attributes.

---

## 31. Recommended Test Matrix

| Scenario | Expected result |
|---|---|
| Default member Analytics | Active Member Population = 781 |
| Sex pivot | Category totals reconcile to filtered people |
| Age pivot | Category totals reconcile to filtered people where age is defined/handled consistently |
| Barangay pivot | Mutually exclusive people categories reconcile |
| Disability pivot | Overlap allowed; denominator = filtered people |
| Skill pivot | Overlap allowed; denominator = filtered people |
| No Skills Recorded | 8 Active members in baseline database |
| Selected skill + include unrecorded | Unrecorded people included in filter and explicitly labeled |
| Service all time | 964 valid transactions |
| Voided sessions | 65 transactions excluded from normal service statistics |
| Service People Served | 660 unique people in baseline all-time service set |
| Historical Inactive service recipients | 118 remain represented in service history |
| Average transactions/person | 1.46 baseline descriptive average |
| Empty filters | Human-centered empty state |
| API failure | Error state, not false empty state |
| Resource warning | No unclosed connection warnings under strict warning mode |

---

## 32. Frontend Refactoring Rules

When reconnecting the frontend, follow these rules.

### 32.1 Do not perform a wholesale rewrite first

Adapt the existing controller and view unless concrete evidence demands a larger change.

### 32.2 Remove statistical inference from JavaScript

The frontend should not decide:

- whether denominator is people or transactions;
- whether categories overlap;
- whether MOE applies;
- whether a value is a service transaction or person count.

### 32.3 Keep presentation logic in frontend

The frontend may decide:

- how to arrange cards;
- whether to show chart or table;
- how to abbreviate visually displayed numbers;
- how to open/close dialogs;
- how to announce the result.

### 32.4 Preserve existing DOM hooks until migration is complete

The cleaned-up Analytics view currently retains existing IDs. Avoid unnecessary ID renaming because it increases regression risk.

### 32.5 Use semantic HTML

Prefer:

- headings;
- labels;
- buttons;
- lists;
- tables;
- dialogs;
- appropriate ARIA only where necessary.

Do not substitute generic clickable `div` elements for native controls unless there is a strong reason.

---

## 33. Proposed Frontend State Model

The Analytics controller should conceptually hold a state object containing:

```text
filters
subject
pivot
report
loading
error
viewMode
chartDirection
```

The `report` object should retain the complete backend metric metadata.

Do not extract only `results` and discard the statistical context.

### 33.1 Result state

Conceptual example:

```javascript
{
  results: [...],
  metadata: {
    population_label: "Active Member Population",
    total_people: 781,
    metric: {
      unit_of_analysis: "unique_person",
      denominator: 781,
      denominator_label: "Active Member Population",
      overlap_allowed: true,
      percentage_definition: "..."
    }
  }
}
```

The exact implementation may differ, but the statistical metadata must survive to the presentation layer.

---

## 34. Recommended Result Summary Cards

The current cards should be reconsidered around the semantic model rather than blindly preserving their old meaning.

Potential information hierarchy:

### Card A — Population

> **Active Member Population**  
> 781 people

### Card B — Included observations

For person views:

> **People in Analysis**  
> 781

For service transaction views:

> **Valid Service Transactions**  
> 964

### Card C — Validation/context

> **Reconciled**  
> Population matches expected aggregation

or:

> **Categories May Overlap**  
> Percentages use people as denominator

The third card should not pretend to be a statistical confidence score.

---

## 35. Accessibility-Friendly Chart Pattern

For visual users, bars/charts can remain attractive.

For NVDA users, each chart item must have a text equivalent.

Recommended pattern:

```text
Disability Type

Visual Impairment — 276 people — 35.3% of Active Member Population
Physical Disability — 241 people — 30.9% of Active Member Population
...

Note: Categories may overlap. Percentages may total more than 100%.
```

This text can coexist with a visual chart.

Do not hide the entire chart's information from screen readers merely because a table view exists unless the accessible table is always readily available.

---

## 36. Searchable Drill-Down Accessibility

The drill-down modal should continue to expose:

- dialog name;
- result summary;
- search field;
- number of matching records;
- keyboard-operable list items;
- Member 360 action.

The screen reader summary should use the correct unit.

Bad:

> `276 records.`

Better:

> `276 people in Visual Impairment.`

For service transaction drill-down:

> `182 valid service transactions in Medical Assistance.`

---

## 37. Performance Considerations

The supplied database is currently modest in size, but Analytics should not assume it will remain so.

### 37.1 Prefer bounded data retrieval

Do not pull unnecessary full member records into Python for every possible metric if a safe SQL aggregation can answer the question directly.

However, do not prematurely optimize by rewriting every query into complex SQL if the existing data model and code are easier to validate in Python.

### 37.2 Preserve correctness first

A simple, testable query is preferable to a clever query whose denominator or overlap semantics are hard to verify.

### 37.3 Drill-down limits

If a future database becomes large, consider pagination/limit mechanisms for drill-down dialogs without changing the reported aggregate count.

---

## 38. Database Change Policy

The Analytics implementation described here does not require destructive database changes.

Do not:

- drop tables;
- reset the database;
- delete voided records;
- delete inactive members;
- rewrite historical service records;
- rename statuses globally;
- introduce status migrations without approval.

A future schema change such as status-effective dates can be proposed separately.

---

## 39. Files Likely to Be Affected During Final Implementation

The exact list may change after implementation review, but likely files include:

### Backend

- `api/routes_analytics.py`
- `api/analytics_calculations.py`
- `api/analytics_validation.py`
- `database.py` only when a data-access correction is necessary and explicitly scoped

### Frontend

- `web/views/analytics.html`
- `web/js/controllers/analytics.js`
- `web/css/styles.css` only for Analytics-specific presentation changes required by the new semantics
- potentially shared accessibility/UI utilities if an existing utility owns the required behavior

### Tests

- existing `tests/test_analytics_chunk1.py`
- existing `tests/test_analytics_chunk2.py`
- future dedicated Analytics frontend/API tests as appropriate

Do not touch unrelated controllers merely to make Analytics code aesthetically consistent.

---

## 40. Suggested Implementation Phases From This Point

### Phase A — Approve Semantic Contract

Confirm:

- Active Member Population as the default current-member label;
- service history includes current Inactive historical recipients;
- voided sessions excluded from normal service statistics;
- No Skills Recorded remains a real category;
- multi-select categories can overlap;
- denominator is backend-defined;
- conventional sampling MOE is not used for complete administrative counts.

### Phase B — Backend Contract Finalization

- stabilize response metadata;
- add/adjust reconciliation metadata;
- remove any remaining backend ambiguity;
- ensure every report type has an explicit unit and denominator.

### Phase C — Frontend Semantic Reconnection

- stop frontend denominator inference;
- use backend percentages;
- display population label;
- display denominator context;
- disclose overlap;
- replace ambiguous Math Valid wording;
- neutralize/remove invalid MOE presentation.

### Phase D — Accessible UX Refinement

- NVDA-friendly result summary;
- consistent live announcements;
- accessible chart/table equivalence;
- keyboard drill-down behavior;
- empty/error state messaging.

### Phase E — End-to-End Validation

- API tests;
- database reconciliation;
- frontend regression checks;
- keyboard checks;
- NVDA hands-on tests;
- baseline database verification.

### Phase F — Documentation and Handoff

- finalize this document based on implementation reality;
- record any deviations;
- provide test evidence;
- prepare agent-specific execution instructions if another coding agent will implement the work.

---

## 41. Definition of Done

The Analytics feature should not be considered complete until all of the following are true.

### Statistical correctness

- Every metric has an explicit unit of analysis.
- Every percentage has an explicit denominator.
- Denominator is not inferred from chart type.
- Multi-select overlap is correctly handled.
- Service transactions and unique people are never silently conflated.
- Voided service sessions are excluded from normal service statistics.
- Historical valid service is retained regardless of current member status.
- No Skills Recorded is preserved.
- Empty result semantics are correct.

### Data integrity

- Baseline database reconciliation passes.
- Important category sums reconcile where mathematically expected.
- Service valid/void totals reconcile.
- People-served and service-transaction counts are independently verified.
- Drill-down results correspond to aggregate categories.

### Frontend correctness

- Population labels are accurate.
- Percentages display the backend-provided values.
- Denominator context is available to users.
- Overlap disclosure is present where applicable.
- Invalid sampling-style MOE is no longer presented as valid administrative certainty.
- Chart and table show the same underlying values.

### Accessibility

- All controls are keyboard reachable.
- Labels/names are meaningful.
- Result updates are announced appropriately.
- Important chart information has a nonvisual equivalent.
- Dialogs are accessible.
- Drill-down keyboard behavior remains functional.
- Focus restoration is preserved.
- No critical information relies only on color.

### Safety and maintainability

- No destructive data migration was performed.
- Existing non-Analytics features still work.
- Changes remain modular.
- Tests exist for changed calculations.
- Resource warnings are absent under strict test execution.

---

## 42. Rules for AI Coding Agents Implementing This Blueprint

An AI coding agent receiving this document must follow these constraints.

### Before editing

1. Read the current `AGENTS.md`.
2. Read this Analytics blueprint.
3. Inspect the current Analytics backend and frontend.
4. Identify the existing metric/data flow before modifying it.
5. Determine whether the requested change is already owned by an existing module.

### During implementation

1. Preserve modular boundaries.
2. Prefer the smallest correct change.
3. Do not rewrite unrelated files.
4. Do not remove existing features unless explicitly requested.
5. Do not change database schema without approval.
6. Do not delete historical records.
7. Do not reclassify member statuses without a migration decision.
8. Do not use visual chart type to infer statistical meaning.
9. Do not hide denominator definitions.
10. Do not reintroduce sampling-style MOE without statistical justification.
11. Do not weaken authentication or authorization.
12. Preserve accessibility.
13. Preserve keyboard shortcuts and focus behavior unless a replacement is demonstrably better and explicitly scoped.

### After implementation

1. Run targeted tests.
2. Run Analytics reconciliation tests against the real/supplied database fixture.
3. Run strict ResourceWarning tests where applicable.
4. Check the API response structure.
5. Check frontend behavior.
6. Check keyboard accessibility.
7. Perform hands-on NVDA verification where available.
8. Report exactly what changed.
9. Report what was tested.
10. Report anything that could not be verified.

Never claim an accessibility improvement was verified solely because the source code appears accessible.

---

## 43. Example Metric Definitions

These examples are intended to remove ambiguity for future implementers.

### Example 1 — Sex

**Question:** What is the sex distribution of the Active Member Population?

- Unit: unique person
- Population: Active members after filters
- Overlap: no
- Denominator: filtered people
- Percentage: category people / filtered people

### Example 2 — Disability

**Question:** What disability categories are represented among the Active Member Population?

- Unit: unique person with disability attribute
- Population: Active members after filters
- Overlap: yes
- Denominator: filtered people
- Percentage: people with category / filtered people
- Percentages may total more than 100%

### Example 3 — Skill

**Question:** What recorded skills are represented among Active members?

- Unit: unique person with skill attribute
- Population: Active members after filters
- Overlap: yes
- `No Skills Recorded`: valid category
- Denominator: filtered people

### Example 4 — Service category

**Question:** What proportion of valid service transactions were Medical Assistance?

- Unit: valid service transaction
- Population: non-voided service activity after filters
- Denominator: valid service transactions
- Percentage: Medical Assistance transactions / valid service transactions

### Example 5 — People Served

**Question:** How many unique people received at least one valid service?

- Unit: unique person
- Population: people represented by valid service transactions
- Count each person once
- No percentage unless explicitly defined against a people-served denominator

### Example 6 — Repeat use

**Question:** How many service transactions occurred per person served?

- Numerator: valid service transactions
- Denominator: unique people served
- Result: descriptive average
- Do not present as a percentage

---

## 44. Known Open Decisions

The following decisions should remain explicit rather than being silently guessed by an implementation agent.

### 44.1 Legacy Inactive meaning

Need business/data owner decision on what existing `Inactive` records represent.

### 44.2 Historical registered population UI

Need decision on whether and where to expose a historical registered population perspective.

### 44.3 Final replacement for MOE card

The backend currently says sampling uncertainty is not applicable. The UI still needs a product decision about which useful administrative indicator replaces the old concept.

### 44.4 Status-effective dates

Potential future schema enhancement; not required for current remediation.

### 44.5 Longitudinal population analysis

Do not claim historical “population as of date” metrics until a valid temporal status model exists.

---

## 45. Recommended Final UX Language

The following wording should be considered the preferred vocabulary during frontend implementation.

### Population

> **Active Member Population**

### People count

> **People**

or:

> **People in Analysis**

### Service count

> **Valid Service Transactions**

### Unique service recipients

> **People Served**

### Overlap

> **Categories may overlap. Percentages are calculated using people as the denominator and may total more than 100%.**

### No skill

> **No Skills Recorded**

### Empty state

> **No people match the current filters.**

or, service mode:

> **No valid service transactions match the current filters.**

### Reconciliation

> **Reconciled**

### Historical service explanation

> **Historical valid service remains included even when a member's current status is Inactive, Deceased, or Transferred.**

These should be adjusted to fit the final interface, but the meanings must not change.

---

## 46. Handoff Instructions for a Human Developer or AI Agent

Before starting implementation, the implementer should be able to answer all of these questions from this document and the codebase:

1. What population is the default member Analytics population?
2. What does Active Member Population mean?
3. What distinguishes People Served from Service Transactions?
4. What happens to voided sessions?
5. What happens to historical service belonging to currently Inactive members?
6. How are Disability and Skill percentages calculated?
7. Why can Disability/Skill percentages exceed 100%?
8. What does No Skills Recorded mean?
9. What does Include Unrecorded Skills mean?
10. Who chooses the denominator?
11. Why should JavaScript not infer the denominator?
12. Why is sampling Margin of Error not automatically appropriate?
13. What does Reconciled mean?
14. What does an empty result mean?
15. What must NVDA be told after generating a report?
16. What must not be changed during this implementation?
17. Which baseline database figures should tests reproduce?
18. Which future decisions are intentionally unresolved?

If an implementer cannot answer these questions, implementation should pause rather than guessing.

---

## 47. Final Guiding Principle

The Analytics Tab should be understandable from the outside and defensible from the inside.

A user should be able to ask:

> “What does this percentage mean?”

and receive an answer from the interface.

A developer should be able to ask:

> “Where did this number come from?”

and trace it through:

```text
population
  -> filters
  -> unit of analysis
  -> aggregation
  -> denominator
  -> validation
  -> API response
  -> frontend presentation
  -> drill-down
```

A future AI coding agent should be able to implement or modify Analytics without having to rediscover the project's statistical intent from scattered JavaScript conditions.

That is the purpose of this blueprint.

