#!/bin/sh
set -eu
db="imker_zucht_test_$$"
createdb -h localhost "$db"
trap 'dropdb -h localhost "$db"' EXIT
ZUCHT_TEST_DATABASE_URL="postgres://localhost/$db" node --experimental-strip-types --test tests/zucht-*.test.mjs
