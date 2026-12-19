#!/bin/sh
set -eu
db="imker_beta_test_$$"
createdb "$db"
trap 'dropdb "$db"' EXIT
BETA_TEST_DATABASE_URL="postgres://localhost/$db" node --experimental-strip-types --test tests/beta.test.mjs
createdb "${db}_subscription"
trap 'dropdb "$db"; dropdb "${db}_subscription"' EXIT
BETA_TEST_DATABASE_URL="postgres://localhost/${db}_subscription" node --experimental-strip-types --test tests/subscription.test.mjs
createdb "${db}_premium"
trap 'dropdb "$db"; dropdb "${db}_subscription"; dropdb "${db}_premium"' EXIT
BETA_TEST_DATABASE_URL="postgres://localhost/${db}_premium" node --experimental-strip-types --test tests/premium-test.test.mjs
